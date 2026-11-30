const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/chat-threads.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }
).outputText;
const module_ = { exports: {} };
vm.runInNewContext(source, { exports: module_.exports, Date, Map, Number, Array, Promise });
const {
  dropRemovedConversations,
  deleteConversationThread,
  dedupeConversationsByParticipant,
  DELETE_CONVERSATION_CONFIRM,
} = module_.exports;

const rows = [{ id: 'a' }, { id: 'b' }];
const ids = (list) => list.map((item) => item.id);

test('a refresh that started before the deletion finished cannot resurrect the row', () => {
  assert.deepEqual(ids(dropRemovedConversations(rows, { a: 200 }, 100)), ['b']);
  assert.deepEqual(ids(dropRemovedConversations(rows, { a: Infinity }, 100)), ['b']);
  assert.deepEqual(ids(dropRemovedConversations(rows, { a: 200 }, 200)), ['b']);
});

test('a refresh started after the deletion keeps a row the other person revived', () => {
  assert.deepEqual(ids(dropRemovedConversations(rows, { a: 200 }, 201)), ['a', 'b']);
  assert.deepEqual(ids(dropRemovedConversations(rows, {}, 0)), ['a', 'b']);
});

const legacy = [
  { id: 'a', participantId: 'p', lastMessageAt: '2026-01-01', unreadCount: 0 },
  { id: 'b', participantId: 'p', lastMessageAt: '2026-02-01', unreadCount: 1 },
  { id: 'c', participantId: 'q', lastMessageAt: '2026-01-01', unreadCount: 0 },
];

test('a thread knows every legacy row of its participant, like web', () => {
  const [thread, other] = dedupeConversationsByParticipant(legacy);
  assert.deepEqual([...thread.siblingIds], ['a', 'b']);
  assert.deepEqual([...other.siblingIds ?? ['c']], ['c']);
});

test('deleting a thread deletes all sibling rows', async () => {
  const [thread] = dedupeConversationsByParticipant(legacy);
  const calls = [];
  const result = await deleteConversationThread(thread, async (id) => calls.push(id));
  assert.deepEqual(calls, ['a', 'b']);
  assert.deepEqual([...result.deleted], ['a', 'b']);
  assert.equal(result.failed.length, 0);
});

test('partial failure keeps the failed rows and reports the error', async () => {
  const [thread] = dedupeConversationsByParticipant(legacy);
  const boom = new Error('Lỗi mạng');
  const result = await deleteConversationThread(thread, async (id) => {
    if (id === 'b') throw boom;
  });
  assert.deepEqual([...result.deleted], ['a']);
  assert.deepEqual([...result.failed], ['b']);
  assert.equal(result.error, boom);
  // rows already deleted are dropped before the thread is rebuilt, the failed row survives
  const left = dedupeConversationsByParticipant(dropRemovedConversations(legacy, { a: 5 }, 1));
  assert.deepEqual([...left.map((item) => item.id)], ['b', 'c']);
});

test('confirm text matches web and the api and screens wire the action', () => {
  assert.match(DELETE_CONVERSATION_CONFIRM, /^Xóa cuộc trò chuyện này khỏi tài khoản của bạn\?/);
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.match(
    read('src/services/chatApi.ts'),
    /axiosClient\.delete\(`\/api\/v1\/chat\/conversations\//
  );
  assert.match(read('src/screens/MessagesScreen.tsx'), /chat:conversation:deleted/);
  assert.match(read('src/screens/MessagesScreen.tsx'), /onLongPress/);
  assert.match(read('src/screens/ConversationDetailScreen.tsx'), /deleteConversation/);
});

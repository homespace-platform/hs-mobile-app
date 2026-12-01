/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

// The AI assistant libs are ports of the web ones; parity cases load both and compare outputs.
const WEB = path.resolve(__dirname, '../../hs-web-app');
const MOBILE_SRC = path.resolve(__dirname, '../src');

function loader(root) {
  const cache = new Map();
  const resolve = (from, request) =>
    `${request.startsWith('@/') ? path.join(root, request.slice(2)) : path.resolve(path.dirname(from), request)}.ts`;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    cache.set(file, module);
    vm.runInThisContext(`(function(module,exports,require){${source}\n})`)(
      module,
      module.exports,
      (request) => load(resolve(file, request))
    );
    return module.exports;
  }
  return (request) => load(resolve(path.join(root, 'x'), request));
}

const web = loader(WEB);
const mobile = loader(MOBILE_SRC);
const plain = (value) =>
  JSON.parse(JSON.stringify(value, (_, v) => (v instanceof Map ? [...v] : v)));

const ID1 = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const ID3 = '33333333-3333-4333-8333-333333333333';

test('suggested questions match web, including the starter questions of a new chat', () => {
  const w = web('@/lib/ai-suggested-questions');
  const m = mobile('@/lib/ai-suggested-questions');
  const cases = [
    [],
    [{ sender: 'me', content: 'Hỏi' }],
    [
      { sender: 'me', content: ' PHÍ  ra sao? ' },
      {
        sender: 'them',
        content: 'x',
        suggestedQuestions: [
          'Phí ra sao?',
          'Tôi ở [khu vực]',
          'Khác?',
          'Khác?',
          'a...',
          'B?',
          'C?',
          'D?',
        ],
      },
    ],
  ];
  for (const messages of cases)
    assert.deepEqual(m.suggestedQuestions(messages), w.suggestedQuestions(messages));
  assert.equal(m.suggestedQuestions([]).length, 3);
});

test('listing cards/links split matches web', () => {
  const w = web('@/lib/ai-listing-cards');
  const m = mobile('@/lib/ai-listing-cards');
  const messages = [
    { id: 'a', sender: 'them', content: '', listingIds: [ID1, ID2, 'bad', ID1.toUpperCase()] },
    { id: 'u', sender: 'me', content: '', listingIds: [ID3] },
    {
      id: 'b',
      sender: 'them',
      content: `| [![x](https://a/b.jpg)](/rent/${ID3}) |`,
      listingIds: [ID1, ID3],
    },
  ];
  assert.deepEqual(plain(m.splitCardsAndLinks(messages)), plain(w.splitCardsAndLinks(messages)));
  assert.deepEqual(plain(m.splitCardsAndLinks(messages)), [
    ['a', { cards: [ID1, ID2], links: [] }],
    ['b', { cards: [], links: [ID1] }],
  ]);
});

test('contract cards, hrefs and notes match web', () => {
  const w = web('@/lib/ai-contract-cards');
  const m = mobile('@/lib/ai-contract-cards');
  const cards = [
    { contractId: ID1, contractNumber: 'HD-1', askerRole: 'TENANT' },
    { contractId: ID1, contractNumber: 'dup', askerRole: 'TENANT' },
    { contractId: ID2, contractNumber: '', askerRole: 'LANDLORD' },
    { contractId: ID3, contractNumber: 'HD-3', askerRole: 'LANDLORD' },
    null,
  ];
  assert.deepEqual(plain(m.safeContractCards(cards)), plain(w.safeContractCards(cards)));
  assert.equal(m.contractHref(cards[3]), `/dashboard/landlord/contracts/${ID3}`);
  for (const status of [
    undefined,
    'NO_RESULTS',
    'TOOL_UNAVAILABLE',
    'LOGIN_REQUIRED',
    'NOT_FOUND',
    'GENERAL_ANSWER',
    'NEEDS_CLARIFICATION',
  ])
    for (const sources of [
      undefined,
      ['RAG'],
      ['CORE_CONTRACT'],
      ['CORE_CONTRACT', 'RAG'],
      ['CORE_APPOINTMENT'],
      ['CORE_NEARBY'],
    ]) {
      assert.equal(m.aiStatusNote(status, sources), w.aiStatusNote(status, sources));
      assert.equal(m.aiSourceNote(sources, status), w.aiSourceNote(sources, status));
    }
});

test('appointment cards and href match web', () => {
  const w = web('@/lib/ai-appointment-cards');
  const m = mobile('@/lib/ai-appointment-cards');
  const card = {
    appointmentId: ID1.toUpperCase(),
    requesterRole: 'RENTER',
    roleLabel: 'Người thuê',
    listingTitle: 'Phòng',
    date: '2026-10-14',
    startTime: '09:00:00',
    endTime: '10:00',
    status: 'CONFIRMED',
    statusLabel: 'Đã xác nhận',
    temporalPhase: 'PAST',
    proposedDate: '2026-10-15',
  };
  for (const c of [
    card,
    { ...card, requesterRole: 'OWNER', status: 'WHAT' },
    { ...card, statusSyncPending: true },
  ]) {
    assert.equal(m.appointmentHref(c), w.appointmentHref(c));
    assert.equal(m.appointmentStateText(c), w.appointmentStateText(c));
    assert.equal(m.currentScheduleText(c), w.currentScheduleText(c));
    assert.equal(m.proposedScheduleText(c), w.proposedScheduleText(c));
  }
  assert.equal(
    m.appointmentHref(card),
    `/dashboard/viewing-schedules/my-bookings?appointmentId=${ID1}&status=CONFIRMED`
  );
  const list = [card, card, { ...card, appointmentId: ID2, listingTitle: '' }];
  assert.deepEqual(plain(m.safeAppointmentCards(list)), plain(w.safeAppointmentCards(list)));
});

test('conversation mapping and pinned grouping', () => {
  const m = mobile('@/lib/ai-conversation');
  const session = m.toAiSession({
    id: 'c',
    title: 'T',
    isPinned: true,
    createdAt: '2026-01-02T03:04:05Z',
    updatedAt: '2026-01-02T03:04:05Z',
    messages: [
      { id: '1', role: 'user', content: 'Q', createdAt: '2026-01-02T03:04:05Z', listingIds: [ID1] },
      {
        id: '2',
        role: 'assistant',
        content: 'A',
        createdAt: '2026-01-02T03:04:05Z',
        status: 'ANSWERED',
        listingIds: [ID1],
      },
    ],
  });
  assert.equal(session.messagesLoaded, true);
  assert.equal(session.messages[0].sender, 'me');
  assert.equal(session.messages[0].listingIds, undefined);
  assert.deepEqual(plain(session.messages[1].listingIds), [ID1]);
  assert.equal(session.messages[1].aiStatus, 'ANSWERED');
  const grouped = m.groupAiSessions([{ id: 'a' }, { id: 'b', isPinned: true }, { id: 'c' }]);
  assert.deepEqual(plain(grouped), {
    pinned: [{ id: 'b', isPinned: true }],
    recent: [{ id: 'a' }, { id: 'c' }],
  });
});

test('rag topics match web', () => {
  const wt = web('@/data/ai-rag-topics');
  const m = mobile('@/lib/ai-rag-topics');
  assert.deepEqual(plain(m.AI_RAG_TOPICS), plain(wt.AI_RAG_TOPICS));
  assert.equal(m.AI_RAG_TOPICS.length, 10);
});

test('markdown subset parser', () => {
  const { parseMarkdown, parseInline } = mobile('@/lib/ai-markdown');
  const blocks = plain(
    parseMarkdown(
      [
        '# Tiêu đề',
        'Dòng **đậm** và *nghiêng*,',
        'mã `x_y` và [tin](/rent/' + ID1 + ').',
        '',
        '- một',
        '  - con',
        '- hai',
        '',
        '2. b',
        '3. c',
        '',
        '> trích',
        '',
        '| Tiêu chí | Tin 1 |',
        '|---|---|',
        '| Ảnh | ![a](https://x/y.jpg) |',
        '| Gần | A<br>B |',
        '',
        '```',
        'code <br>',
        '```',
        '---',
        'snake_case_name <br> bất động sản',
      ].join('\n')
    )
  );
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'paragraph', 'list', 'list', 'blockquote', 'table', 'code', 'hr', 'paragraph']
  );
  assert.deepEqual(
    blocks[1].children.map((n) => n.type),
    ['text', 'strong', 'text', 'em', 'text', 'code', 'text', 'link', 'text']
  );
  assert.equal(blocks[1].children[2].text, ' và ');
  assert.equal(blocks[1].children[4].text, ', mã ');
  assert.equal(blocks[1].children[7].href, `/rent/${ID1}`);
  assert.deepEqual(
    blocks[2].items.map((i) => i.depth),
    [0, 1, 0]
  );
  assert.equal(blocks[3].ordered, true);
  assert.equal(blocks[3].start, 2);
  assert.equal(blocks[5].header.length, 2);
  assert.equal(blocks[5].rows[0][1][0].type, 'image');
  assert.deepEqual(
    blocks[5].rows[1][1].map((n) => n.type),
    ['text', 'break', 'text']
  );
  assert.equal(blocks[6].text, 'code <br>');
  // Outside a table cell <br> stays text; housing wording is applied like web.
  assert.deepEqual(blocks[8].children, [
    { type: 'text', text: 'snake_case_name <br> nhà cho thuê' },
  ]);
  assert.deepEqual(plain(parseInline('**[x](https://a.b)**')), [
    {
      type: 'strong',
      children: [{ type: 'link', href: 'https://a.b', children: [{ type: 'text', text: 'x' }] }],
    },
  ]);
});

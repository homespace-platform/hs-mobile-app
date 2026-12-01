/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/ai-suggested-questions.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const mod = { exports: {} };
vm.runInThisContext(`(function(module,exports){${source}\n})`)(mod, mod.exports);
const { suggestedQuestions } = mod.exports;

const ai = (suggestedQuestions) => ({ sender: 'them', content: 'x', suggestedQuestions });
const user = (content) => ({ sender: 'me', content });

test('only the last AI message yields chips; a new chat shows starters', () => {
  assert.equal(suggestedQuestions([]).length, 3); // web's starter questions
  assert.deepEqual(suggestedQuestions([ai(['A?']), user('B')]), []);
  assert.deepEqual(suggestedQuestions([ai(['A?']), user('B'), ai(['C?'])]), ['C?']);
});

test('filters placeholders, dedupes, caps at 4 and drops the latest user question', () => {
  const items = [
    'Phí ra sao?',
    ' Phí ra sao? ',
    'Tôi ở [khu vực]',
    'Ngân sách ...',
    '',
    'x'.repeat(501),
    'Rộng hơn?',
    'Ban công?',
    'Gần trường?',
    'Thêm?',
  ];
  assert.deepEqual(suggestedQuestions([user('khác'), ai(items)]), [
    'Phí ra sao?',
    'Rộng hơn?',
    'Ban công?',
    'Gần trường?',
  ]);
  assert.deepEqual(suggestedQuestions([user(' PHÍ  ra sao? '), ai(['Phí ra sao?', 'Khác?'])]), [
    'Khác?',
  ]);
});

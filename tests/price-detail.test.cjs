/* global __dirname */
// Price comparison on the detail screen must match web (labels, rule) and never leak AI calls elsewhere.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const BLOCK = 'src/components/listing-detail/PriceCompareBlock.tsx';

function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });
}

function loadBlock() {
  const source = ts.transpileModule(read(BLOCK), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const mod = { exports: {} };
  const stub = new Proxy({}, { get: () => () => null });
  const real = { '@/lib/price-insight': { classifyPrice: () => 'FAIR' } };
  const resolve = (name) =>
    real[name] ?? (name === 'react/jsx-runtime' ? { jsx() {}, jsxs() {} } : stub);
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(resolve, mod, mod.exports);
  return mod.exports;
}

test('only the detail block imports the AI price insight lib', () => {
  const importers = walk('src').filter(
    (f) => !f.startsWith('src/lib/price-') && /from '@\/lib\/price-insight'/.test(read(f))
  );
  assert.deepEqual(importers, [BLOCK]);
  for (const f of walk('src/components/home')) assert.doesNotMatch(read(f), /price-insight/);
  assert.doesNotMatch(read('src/screens/HomeScreen.tsx'), /price-insight/);
});

test('block is rendered only for a signed-in viewer on the detail screen', () => {
  const screen = read('src/screens/ListingDetailScreen.tsx');
  assert.match(
    screen,
    /priceSlot=\{userId && listing \? <PriceCompareBlock listing=\{listing\} \/> : null\}/
  );
  assert.equal((screen.match(/<PriceCompareBlock/g) || []).length, 1);
  assert.match(read('src/components/listing-detail/OverviewCard.tsx'), /\{priceSlot\}/);
});

test('load is deferred, single-shot per listing id, and cleaned up', () => {
  const src = read(BLOCK);
  assert.match(src, /InteractionManager\.runAfterInteractions/);
  assert.match(src, /\}, 500\)/);
  assert.match(src, /\[listing\.id\]/);
  assert.match(src, /task\.cancel\(\)/);
  assert.match(src, /clearTimeout\(timer\)/);
});

test('no literal or palette colors in the block', () => {
  const src = read(BLOCK);
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  assert.doesNotMatch(
    src,
    /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/
  );
});

test('badge labels equal web and map to semantic status tokens', () => {
  const { BADGES, HELP } = loadBlock();
  assert.deepEqual(Object.fromEntries(Object.entries(BADGES).map(([k, v]) => [k, v.label])), {
    LOW: 'Thấp hơn mức gợi ý',
    FAIR: 'Phù hợp với mức gợi ý',
    HIGH: 'Cao hơn mức gợi ý',
  });
  assert.equal(BADGES.FAIR.text, 'text-success');
  assert.equal(BADGES.HIGH.text, 'text-warning');
  assert.equal(BADGES.LOW.text, 'text-primary');
  assert.equal(
    HELP,
    'Mức gợi ý được tính từ các tin có diện tích, vị trí, nội thất tương tự trên HomeSpace.'
  );
});

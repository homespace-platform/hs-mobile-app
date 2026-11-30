/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const source = ts.transpileModule(fs.readFileSync(path.join(ROOT, file), 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  cache.set(file, mod);
  const resolve = (name) =>
    name.startsWith('@/') ? load(`src/${name.slice(2)}.ts`) : require(name);
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(resolve, mod, mod.exports);
  return mod.exports;
}
const { startState, outcomeState, createRequestGuard } = load(
  'src/components/home/area-price-state.ts'
);
const item = (priceAmount, priceUnit = 'MONTH') => ({ priceAmount, priceUnit });

test('no city -> no-area without a request; city -> loading', () => {
  assert.equal(startState('').status, 'no-area');
  assert.equal(startState(undefined).status, 'no-area');
  assert.equal(startState('79').status, 'loading');
});

test('API outcome: ready with >= 3 monthly prices, few below, error on failure', () => {
  const ready = outcomeState({ result: [item(3e6), item(5e6), item(7e6)], totalElements: 10 });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.summary.median, 5e6);
  assert.equal(ready.summary.count, 3);
  assert.equal(ready.summary.total, 10);
  assert.equal(outcomeState({ result: [item(3e6), item(5e6)], totalElements: 2 }).status, 'few');
  // non-monthly units are not comparable, so they do not count
  assert.equal(
    outcomeState({ result: [item(1, 'M2'), item(2, 'M2'), item(3, 'M2')] }).status,
    'few'
  );
  assert.equal(outcomeState({ result: null }).status, 'few');
  assert.equal(outcomeState(null).status, 'error');
});

test('request guard: only the latest request may land; category switch invalidates in-flight', () => {
  const guard = createRequestGuard();
  const first = guard.next();
  const second = guard.next();
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
  guard.invalidate(); // category chip pressed
  assert.equal(guard.isCurrent(second), false);
  assert.equal(guard.isCurrent(guard.next()), true);
});

test('source guard: only price-area, no other price libs, no literal colors', () => {
  for (const file of ['PriceExplorer.tsx', 'AreaPriceResult.tsx', 'area-price-state.ts']) {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/home', file), 'utf8');
    assert.doesNotMatch(src, /price-(suggestion|insight|assist)/, file);
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/, file);
    assert.doesNotMatch(
      src,
      /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/,
      file
    );
  }
  const explorer = fs.readFileSync(
    path.join(ROOT, 'src/components/home/PriceExplorer.tsx'),
    'utf8'
  );
  assert.match(explorer, /@\/lib\/price-area/);
  assert.doesNotMatch(explorer, /\/ai\b|aiApi|Ai[A-Z]\w*Service/);
});

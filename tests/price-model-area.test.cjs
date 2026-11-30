/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

// The lib has no imports, so one transpile + run is enough (same loader idea as price-logic.test.cjs).
function loadLib(file) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(require, mod, mod.exports);
  return mod.exports;
}

const m = loadLib(path.join(__dirname, '..', 'src/lib/price-model-area.ts'));
const WEB = path.join(__dirname, '..', '..', 'hs-web-app', 'lib', 'price-model-area.ts');

const ANSWER = {
  estimate: 14_800_000,
  low: 13_400_000,
  high: 16_300_000,
  pricePerM2: 247410,
  marginPercent: 9.7,
  trainedAt: '2026-11-30T06:24:02.024488+00:00',
  wardId: '7692',
  wardName: 'Phường Sài Gòn',
  category: 'APARTMENT',
  dataNote: 'simulated',
};
const DEFAULTS = {
  wardId: '7692',
  wardName: 'Phường Sài Gòn',
  category: 'APARTMENT',
  areaM2: 69,
  bedroomCount: 2,
  bathroomCount: 2,
  furnishingStatus: 'FULLY_FURNISHED',
  estimate: ANSWER,
};

test('answers and defaults are accepted only when every field can be shown', () => {
  assert.equal(m.normalizeAnswer(ANSWER).estimate, 14_800_000);
  const bad = [
    null,
    {},
    { ...ANSWER, estimate: 0 },
    { ...ANSWER, low: 15_000_000 },
    { ...ANSWER, trainedAt: 'yesterday' },
    { ...ANSWER, wardName: ' ' },
    { ...ANSWER, estimate: NaN },
  ];
  for (const raw of bad) assert.equal(m.normalizeAnswer(raw), null, JSON.stringify(raw));
  assert.deepEqual(m.normalizeAreaDefaults(DEFAULTS).form, {
    areaM2: 69,
    bedroomCount: 2,
    bathroomCount: 2,
    furnishingStatus: 'FULLY_FURNISHED',
  });
  const room = m.normalizeAreaDefaults({
    ...DEFAULTS,
    category: 'ROOM',
    bedroomCount: null,
    bathroomCount: null,
  });
  assert.equal(room.form.bedroomCount, null);
  const badDefaults = [
    { ...DEFAULTS, category: 'VILLA' },
    { ...DEFAULTS, areaM2: 0 },
    { ...DEFAULTS, furnishingStatus: 'ROYAL' },
    { ...DEFAULTS, bedroomCount: null },
    { ...DEFAULTS, category: 'ROOM', bedroomCount: 2 },
    { ...DEFAULTS, bedroomCount: 99 },
  ];
  for (const raw of badDefaults)
    assert.equal(m.normalizeAreaDefaults(raw), null, JSON.stringify(raw));
});

test('typed area and counts, fields per category, golden text', () => {
  assert.equal(m.parseAreaM2(' 45,5 '), 45.5);
  for (const bad of ['', '4', '501', '-5', '45.123', '45m2'])
    assert.equal(m.parseAreaM2(bad), null, bad);
  assert.equal(m.parseCount('3'), 3);
  for (const bad of ['', '21', '-1', '1.5', 'abc']) assert.equal(m.parseCount(bad), null, bad);
  assert.deepEqual(m.formFields('ROOM'), ['area', 'furnishing']);
  assert.deepEqual(m.formFields('HOUSE'), ['area', 'bedrooms', 'bathrooms', 'furnishing']);
  const v = m.buildAnswerView(m.normalizeAnswer(ANSWER), 'Căn hộ chung cư', 'x');
  assert.equal(v.title, 'Giá ước tính từ model cho Phường Sài Gòn');
  assert.equal(v.estimateLine, 'Khoảng 14,8 triệu/tháng');
  assert.equal(v.rangeLine, 'Thường gặp từ 13,4 đến 16,3 triệu/tháng');
  assert.equal(v.perM2Line, 'Khoảng 247.410 ₫/m²');
  assert.equal(
    v.footnote,
    'Model học từ giá thuê mô phỏng của các tin đăng. Sai số trung bình khoảng 9,7%. Cập nhật tháng 11/2026.'
  );
});

test("the server's explanation is shown only when it is a short plain text", () => {
  const sentence =
    'Thông tin này nằm ngoài dữ liệu model đã học (căn hộ: diện tích từ 32 đến 118 m²). Hãy nhập trong khoảng này.';
  assert.equal(m.problemMessage(sentence), sentence);
  for (const detail of [undefined, null, '', '   ', 42, [{ msg: 'x' }], 'x'.repeat(401)])
    assert.equal(m.problemMessage(detail), m.ANSWER_UNAVAILABLE);
});

test('search from this range: the list filters that reproduce what was priced', () => {
  const form = {
    areaM2: 69,
    bedroomCount: 2,
    bathroomCount: 2,
    furnishingStatus: 'FULLY_FURNISHED',
  };
  assert.deepEqual(m.rentSearchFor('APARTMENT', 9_700_000, 11_800_000, form), {
    category: 'apartment',
    minPrice: 9,
    maxPrice: 12,
    areaRange: '50_80',
    beds: '2',
    baths: '2',
  });
  const room = m.rentSearchFor('ROOM', 5_000_000, 6_000_000, {
    areaM2: 25,
    bedroomCount: null,
    bathroomCount: null,
    furnishingStatus: 'BASIC',
  });
  assert.equal(room.beds, undefined);
  assert.equal(room.areaRange, 'under_30');
  for (const [area, id] of [
    [29.9, 'under_30'],
    [30, '30_50'],
    [50, '50_80'],
    [250, 'over_250'],
  ])
    assert.equal(m.areaRangeId(area), id, String(area));
});

test('same rules and words as the web lib (skipped when the web repo is not next to this one)', (t) => {
  if (!fs.existsSync(WEB)) return t.skip('hs-web-app not found');
  const w = loadLib(WEB);
  assert.deepEqual(
    m.buildAnswerView(m.normalizeAnswer(ANSWER), 'Căn hộ chung cư', 'x'),
    w.buildAnswerView(w.normalizeAnswer(ANSWER), 'Căn hộ chung cư', 'x')
  );
  assert.deepEqual(m.normalizeAreaDefaults(DEFAULTS), w.normalizeAreaDefaults(DEFAULTS));
  for (const text of ['45', '45,5', '4', '501', '', 'x'])
    assert.equal(m.parseAreaM2(text), w.parseAreaM2(text), text);
  for (const text of ['0', '3', '21', '', '1.5'])
    assert.equal(m.parseCount(text), w.parseCount(text), text);
  for (const key of [
    'WARD_HINT',
    'FORM_HINT',
    'AREA_LABEL',
    'BEDROOM_LABEL',
    'BATHROOM_LABEL',
    'FURNISHING_LABEL',
    'AREA_INVALID',
    'COUNT_INVALID',
    'ANSWER_UNAVAILABLE',
    'MODEL_AREA_TIMEOUT_MS',
  ])
    assert.equal(m[key], w[key], key);
  assert.deepEqual(m.FURNISHING_OPTIONS, w.FURNISHING_OPTIONS);
  for (const n of [0, 999, 1000, 12_345_678]) assert.equal(m.formatVnd(n), w.formatVnd(n));
  for (const detail of ['ok', '', undefined, 'x'.repeat(401)])
    assert.equal(m.problemMessage(detail), w.problemMessage(detail));
  const forms = [
    { areaM2: 69, bedroomCount: 2, bathroomCount: 2, furnishingStatus: 'BASIC' },
    { areaM2: 325, bedroomCount: 5, bathroomCount: 0, furnishingStatus: 'BASIC' },
    { areaM2: 25, bedroomCount: null, bathroomCount: null, furnishingStatus: 'BASIC' },
  ];
  for (const category of ['ROOM', 'APARTMENT', 'HOUSE'])
    for (const f of forms)
      assert.deepEqual(
        m.rentSearchFor(category, 9_700_000, 11_800_000, f),
        w.rentSearchFor(category, 9_700_000, 11_800_000, f)
      );
  assert.equal(m.SEARCH_BUTTON, w.SEARCH_BUTTON);
});

/* global __dirname */
// Mobile price-negotiation lib: golden values taken from hs-web-app/lib/price-negotiation.ts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

function load(file) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(require, mod, mod.exports);
  return mod.exports;
}

const lib = load(path.join(__dirname, '..', 'src', 'lib', 'price-negotiation.ts'));
const webFile = path.join(__dirname, '..', '..', 'hs-web-app', 'lib', 'price-negotiation.ts');

test('range, validation and formatting golden values', () => {
  assert.deepEqual(lib.allowedProposalRange(5_000_000), { min: 3_500_000, max: 4_999_999 });
  assert.equal(lib.allowedProposalRange(0), null);
  assert.equal(lib.formatVnd(12500000), '12.500.000 ₫');
  assert.equal(lib.parseVnd('12.500.000 đ'), 12500000);
  assert.equal(lib.parseVnd(''), null);
  assert.equal(lib.validateProposal(5_000_000, 3_500_000), null);
  assert.equal(
    lib.validateProposal(5_000_000, 5_000_000),
    'Giá đề xuất phải từ 3.500.000 ₫ đến 4.999.999 ₫.'
  );
  assert.equal(lib.validateProposal(5_000_000, null), 'Vui lòng nhập giá bạn muốn đề xuất.');
  assert.deepEqual(lib.savingVsCurrent(5_000_000, 4_000_000), { amount: 1_000_000, percent: 20 });
  assert.equal(lib.negotiationStatusLabel('PENDING'), 'Đang chờ chủ nhà');
  assert.equal(lib.NEGOTIATION_MESSAGE_MAX, 300);
  assert.equal(
    lib.timeLeftText('2026-01-01T02:05:00Z', Date.parse('2026-01-01T00:00:00Z')),
    'Còn 2 giờ 5 phút'
  );
  assert.equal(
    lib.timeLeftText('2026-01-01T00:00:00Z', Date.parse('2026-01-01T00:00:01Z')),
    'Đã hết hạn'
  );
  assert.equal(
    lib.acceptConfirmText(4_000_000),
    'Cập nhật giá tin về 4.000.000 ₫/tháng theo đề xuất này? Các đề xuất còn lại của tin này sẽ tự động bị từ chối kèm lý do.'
  );
});

test('matches the live web lib', { skip: !fs.existsSync(webFile) }, () => {
  const web = load(webFile);
  const now = Date.parse('2026-01-01T00:00:00Z');
  for (const price of [0, 1, 999_999, 5_000_000, 12_345_678]) {
    assert.deepEqual(lib.allowedProposalRange(price), web.allowedProposalRange(price));
    assert.equal(lib.proposalRangeHint(price), web.proposalRangeHint(price));
    for (const v of [null, 1, 3_500_000, 4_999_999, price]) {
      assert.equal(lib.validateProposal(price, v), web.validateProposal(price, v));
    }
    assert.deepEqual(lib.savingVsCurrent(price, 3_000_000), web.savingVsCurrent(price, 3_000_000));
  }
  for (const s of Object.keys(web.NEGOTIATION_STATUS_LABELS)) {
    assert.equal(lib.negotiationStatusLabel(s), web.negotiationStatusLabel(s));
  }
  for (const iso of [
    null,
    '2026-01-03T05:00:00Z',
    '2026-01-01T00:20:00Z',
    '2025-12-31T00:00:00Z',
  ]) {
    assert.equal(lib.timeLeftText(iso, now), web.timeLeftText(iso, now));
  }
  assert.equal(lib.formatVnd(1234567), web.formatVnd(1234567));
});

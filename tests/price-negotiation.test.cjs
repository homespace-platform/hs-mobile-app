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
});

test('redesign helpers golden values', () => {
  assert.deepEqual(lib.statusPill('PENDING', 'OWNER'), {
    label: 'Chờ bạn trả lời',
    tone: 'warning',
  });
  assert.deepEqual(lib.statusPill('PENDING', 'RENTER'), {
    label: 'Đang chờ chủ nhà',
    tone: 'warning',
  });
  assert.deepEqual(lib.statusesForTab('REJECTED'), ['REJECTED', 'AUTO_REJECTED']);
  assert.deepEqual(lib.statusesForTab('CLOSED'), ['EXPIRED', 'CANCELLED_BY_RENTER']);
  assert.equal(lib.tabForStatus('AUTO_REJECTED'), 'REJECTED');
  assert.equal(lib.tabForStatus('nope'), null);
  assert.deepEqual(lib.formatDeadline('2026-12-03T16:59:00Z', Date.parse('2026-12-01T16:59:00Z')), {
    text: 'Hết hạn 23:59, 03/12/2026',
    left: 'Còn 2 ngày',
  });
  assert.deepEqual(lib.formatDeadline(null, 0), { text: '', left: '' });
  assert.equal(lib.formatMillion(14_800_000), '14,8 triệu');
  assert.deepEqual(lib.priceDelta(14_800_000, 13_000_000), {
    amount: 1_800_000,
    percent: 12,
    text: '−1,8 triệu · −12%',
  });
  assert.equal(lib.priceDelta(5_000_000, 5_000_000).text, '');
  assert.equal(
    lib.priceComparisonText(14_800_000, 13_000_000),
    'Giá tin 14,8 triệu → Đề xuất 13 triệu/tháng'
  );
  assert.equal(lib.quickProposal(14_800_000, 10), 13_300_000);
  assert.equal(lib.quickProposal(5_000_000, 15), 4_300_000);
  assert.equal(lib.quickProposal(150_000, 5), 105_000); // clamped up to 70%
  assert.equal(lib.quickProposal(0, 5), null);
  assert.equal(lib.initials('Nguyễn Văn An'), 'NA');
  assert.equal(lib.initials('  an '), 'A');
  assert.equal(lib.initials(null), '');
  assert.deepEqual(lib.acceptConfirmLines(14_800_000, 13_000_000, 2), [
    'Giá tin sẽ đổi từ 14.800.000 ₫ thành 13.000.000 ₫/tháng.',
    '2 đề xuất khác đang chờ cho tin này sẽ tự động bị từ chối kèm lý do.',
  ]);
  assert.equal(lib.acceptConfirmLines(14_800_000, 13_000_000, 0).length, 1);
  assert.deepEqual(lib.acceptConfirmLines(14_800_000, 13_000_000, null), [
    'Giá tin sẽ đổi từ 14.800.000 ₫ thành 13.000.000 ₫/tháng.',
    'Các đề xuất khác đang chờ cho tin này (nếu có) sẽ tự động bị từ chối kèm lý do.',
  ]);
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
  // Redesign helpers: same names, numbers and wording as the web.
  for (const s of [...Object.keys(web.NEGOTIATION_STATUS_LABELS), 'UNKNOWN']) {
    for (const viewer of ['OWNER', 'RENTER']) {
      assert.deepEqual(lib.statusPill(s, viewer), web.statusPill(s, viewer));
    }
    assert.equal(lib.tabForStatus(s), web.tabForStatus(s));
  }
  assert.deepEqual(lib.NEGOTIATION_TABS, web.NEGOTIATION_TABS);
  for (const t of web.NEGOTIATION_TABS) {
    assert.deepEqual(lib.statusesForTab(t.key), web.statusesForTab(t.key));
  }
  for (const iso of [null, '2026-12-03T16:59:00Z', '2026-01-01T00:20:00Z', 'bad']) {
    assert.deepEqual(lib.formatDeadline(iso, now), web.formatDeadline(iso, now));
  }
  assert.deepEqual(lib.QUICK_PROPOSAL_PERCENTS, web.QUICK_PROPOSAL_PERCENTS);
  for (const price of [0, 150_000, 5_000_000, 12_345_678, 14_800_000]) {
    for (const p of [5, 10, 15])
      assert.equal(lib.quickProposal(price, p), web.quickProposal(price, p));
    for (const v of [0, 3_000_000, 13_000_000]) {
      assert.deepEqual(lib.priceDelta(price, v), web.priceDelta(price, v));
      assert.equal(lib.priceComparisonText(price, v), web.priceComparisonText(price, v));
      for (const n of [null, 0, 1, 3]) {
        assert.deepEqual(lib.acceptConfirmLines(price, v, n), web.acceptConfirmLines(price, v, n));
      }
    }
  }
  for (const name of [null, '', 'an', 'Nguyễn Văn An', '  Trần   Bình ']) {
    assert.equal(lib.initials(name), web.initials(name));
  }
});

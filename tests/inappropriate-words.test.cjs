const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/inappropriate-words.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const mod = { exports: {} };
new Function('module', 'exports', source)(mod, mod.exports);
const { hasInappropriateWords, findInappropriateFields, inappropriateMessage } = mod.exports;

test('matches every banned word as a whole word, any case', () => {
  for (const word of [
    'địt',
    'đụ',
    'đéo',
    'lồn',
    'cặc',
    'buồi',
    'đĩ',
    'vcl',
    'vkl',
    'đmm',
    'đcm',
    'clgt',
  ])
    assert.ok(hasInappropriateWords(`Phòng đẹp ${word.toUpperCase()}!`), word);
  assert.ok(hasInappropriateWords('VCL, rẻ quá'));
  assert.ok(hasInappropriateWords('(đéo)'));
});

test('does not match words that only contain a banned word', () => {
  for (const text of [
    'Có lồng chim',
    'Gần chợ Đụn',
    'Cạnh đình Điếm',
    'Cặp sách',
    'Điện 3.500đ',
    'vcl2',
    'clgt_x',
    '',
    null,
    undefined,
  ])
    assert.equal(hasInappropriateWords(text), false, String(text));
});

test('returns each offending label once, in order', () => {
  const labels = findInappropriateFields([
    { label: 'Tiêu đề', text: 'Căn hộ đẹp' },
    { label: 'Mô tả', text: 'đéo có gì' },
    { label: 'Tài sản bàn giao', text: 'Tủ lạnh' },
    { label: 'Tài sản bàn giao', text: 'Giường cặc' },
    { label: 'Tài sản bàn giao', text: 'vcl' },
    { label: 'Mã căn', text: null },
  ]);
  assert.deepEqual(labels, ['Mô tả', 'Tài sản bàn giao']);
  assert.equal(
    inappropriateMessage(labels),
    'Ngôn từ không phù hợp ở: Mô tả, Tài sản bàn giao. Vui lòng sửa trước khi gửi duyệt.'
  );
  assert.deepEqual(findInappropriateFields([{ label: 'Tiêu đề', text: 'Có lồng' }]), []);
});

test('decomposed (NFD) Vietnamese is normalized first', () => {
  assert.ok(hasInappropriateWords('đéo'.normalize('NFD')));
  assert.equal(hasInappropriateWords('lồng'.normalize('NFD')), false);
});

test('scans the room code as "Mã căn" and skips hidden apartment fields', () => {
  const state = {
    basicInfo: { category: 'room', title: 'Phòng đẹp', description: 'Gần chợ' },
    apartmentDetails: { projectName: 'vcl', buildingBlock: '', unitNumber: '', view: '' },
    roomDetails: { roomCode: 'P1 clgt' },
    furnishingAssets: [{ assetName: 'Tủ', conditionNote: 'đmm' }],
    selectedAmenities: ['AIR_CONDITIONER', 'Sân đĩ'],
    monthlyExpenses: { customFees: [{ name: 'Phí vkl' }] },
    listingPolicies: [{ code: 'petPolicy', value: 'ALLOWED', note: 'đéo nuôi' }],
  };
  assert.deepEqual(findInappropriateFields(mod.exports.inappropriateFieldsOf(state)), [
    'Mã căn',
    'Tài sản bàn giao',
    'Tiện ích khác',
    'Khoản phí khác',
    'Nội quy & chính sách',
  ]);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/listing-precheck.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const mod = { exports: {} };
new Function('module', 'exports', source)(mod, mod.exports);
const { precheckBlock, precheckMessage, buildPrecheckRequest, submitGate } = mod.exports;

test('only MANUAL blocks; APPROVE, UNAVAILABLE and errors continue', () => {
  assert.deepEqual(precheckBlock({ verdict: 'MANUAL', reasons: ['Ảnh mờ'] }), ['Ảnh mờ']);
  const fallback = ['Tin cần được điều chỉnh trước khi gửi duyệt.'];
  assert.deepEqual(precheckBlock({ verdict: 'MANUAL' }), fallback);
  assert.deepEqual(precheckBlock({ verdict: 'MANUAL', reasons: [' '] }), fallback);
  assert.equal(precheckBlock({ verdict: 'APPROVE', reasons: [] }), null);
  assert.equal(precheckBlock({ verdict: 'UNAVAILABLE', reasons: [] }), null);
  assert.equal(precheckBlock(null), null);
  assert.equal(precheckBlock(undefined), null);
  assert.equal(
    precheckMessage(['Ảnh mờ', 'Giá bất thường']),
    '• Ảnh mờ\n• Giá bất thường\nVui lòng sửa các điểm trên rồi gửi lại.'
  );
});

test('submit gate: language goes to the dialog, AI only when everything is clean', () => {
  const line = 'Ngôn từ không phù hợp ở: Tiêu đề, Mô tả.';
  // Validation errors and language found together: dialog shows the language, no AI.
  assert.deepEqual(submitGate(false, ['Tiêu đề', 'Mô tả']), { reasons: [line], runAi: false });
  assert.deepEqual(submitGate(true, ['Tiêu đề', 'Mô tả']), { reasons: [line], runAi: false });
  // Only validation errors: inline only, no dialog, no AI.
  assert.deepEqual(submitGate(false, []), { reasons: [], runAi: false });
  // Clean: proceed to the AI.
  assert.deepEqual(submitGate(true, []), { reasons: [], runAi: true });
  assert.equal(
    precheckMessage([line]),
    `• ${line}
Vui lòng sửa các điểm trên rồi gửi lại.`
  );
});

test('builds the request from the core payload', () => {
  const request = buildPrecheckRequest(
    {
      category: 'ROOM',
      title: 'Phòng',
      description: 'Mô tả',
      areaM2: 20,
      apartmentDetail: null,
      houseDetail: null,
      roomDetail: { roomCode: 'P1', floorNumber: 2, maxOccupants: 2, furnishingStatus: 'BASIC' },
      furnishings: [{ assetName: 'Tủ', conditionNote: null }],
      customAmenities: ['Sân phơi'],
      pricing: { amount: 3000000, unit: 'MONTH', depositMonths: 1, minimumLeaseMonths: 6 },
      charges: [
        { chargeType: 'ELECTRICITY', billingMethod: 'PER_KWH', amount: 3500 },
        { chargeType: 'OTHER', billingMethod: 'PER_MONTH', amount: 50000, customName: 'Thang máy' },
      ],
      policies: [
        { code: 'petPolicy', value: 'NOT_ALLOWED', note: 'Không nuôi chó' },
        { code: 'sharedAmenitiesPolicy', value: 'Sân phơi chung', note: '' },
      ],
    },
    {
      wardId: 'w1',
      imageCount: 3,
      policyDefinitions: [
        { code: 'petPolicy', valueType: 'PERMISSION' },
        { code: 'sharedAmenitiesPolicy', valueType: 'TEXT' },
      ],
    }
  );
  assert.equal(request.unitCode, 'P1');
  assert.equal(request.floor, 2);
  assert.equal(request.wardId, 'w1');
  assert.equal(request.imageCount, 3);
  assert.deepEqual(request.electricity, { mode: 'PER_KWH', rate: 3500 });
  assert.equal(request.water, null);
  assert.deepEqual(request.customFees, [{ name: 'Thang máy', amount: 50000 }]);
  assert.equal(request.policyNotes.pets, 'Không nuôi chó');
  assert.equal(request.policyNotes.commonAreas, 'Sân phơi chung');
  assert.equal(request.policyNotes.smoking, null);
  assert.equal(request.projectName, null);
});

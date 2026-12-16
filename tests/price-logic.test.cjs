/* global __dirname */
// Port of the web price tests (price-area / price-assist / price-suggestion / price-insight) against the mobile libs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test, beforeEach } = require('node:test');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');
// Fresh module graph per call so mocks never leak between suites; '@/x' resolves to src/x.ts.
function load(file, mocks = {}) {
  const cache = new Map();
  const get = (rel) => {
    if (cache.has(rel)) return cache.get(rel).exports;
    const source = ts.transpileModule(fs.readFileSync(path.join(ROOT, rel), 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const mod = { exports: {} };
    cache.set(rel, mod);
    const resolve = (name) =>
      name in mocks
        ? mocks[name]
        : name.startsWith('@/')
          ? get(`src/${name.slice(2)}.ts`)
          : require(name);
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(
      resolve,
      mod,
      mod.exports
    );
    return mod.exports;
  };
  return get(file);
}
const axiosMock = (post) => ({ '@/lib/axios-client': { __esModule: true, default: { post } } });

// ---- price-area ----
const { summarizeAreaPrices, formatMillion, SAMPLE_SIZE } = load('src/lib/price-area.ts');
const monthly = (...prices) => prices.map((priceAmount) => ({ priceAmount, priceUnit: 'MONTH' }));

test('area: median and quartiles for an even and an odd number of listings', () => {
  const even = summarizeAreaPrices(monthly(8, 1, 7, 2, 6, 3, 5, 4));
  assert.equal(even.median, 4.5);
  assert.equal(even.low, 2);
  assert.equal(even.high, 6);
  assert.equal(even.min, 1);
  assert.equal(even.max, 8);
  const odd = summarizeAreaPrices(monthly(5, 1, 3, 2, 4));
  assert.deepEqual([odd.median, odd.low, odd.high], [3, 2, 4]);
});

test('area: only monthly prices count; per-person, zero and broken prices are ignored', () => {
  const items = [
    ...monthly(3e6, 4e6, 5e6),
    { priceAmount: 900000, priceUnit: 'PERSON_MONTH' },
    { priceAmount: 0, priceUnit: 'MONTH' },
    { priceAmount: null, priceUnit: 'ROOM_MONTH' },
    { priceAmount: Number.NaN, priceUnit: 'MONTH' },
    { priceAmount: 6e6, priceUnit: 'ROOM_MONTH' },
  ];
  const s = summarizeAreaPrices(items);
  assert.equal(s.count, 4);
  assert.equal(s.median, 4.5e6);
});

test('area: fewer than 3 usable listings gives no summary', () => {
  assert.equal(summarizeAreaPrices([]), null);
  assert.equal(summarizeAreaPrices(monthly(3e6, 4e6)), null);
  assert.equal(
    summarizeAreaPrices([...monthly(3e6, 4e6), { priceAmount: 9e5, priceUnit: 'PERSON_MONTH' }]),
    null
  );
});

test('area: total comes from the API when it is larger, otherwise equals the sample', () => {
  assert.equal(summarizeAreaPrices(monthly(1, 2, 3), 120).total, 120);
  assert.equal(summarizeAreaPrices(monthly(1, 2, 3), 2).total, 3);
  assert.equal(summarizeAreaPrices(monthly(1, 2, 3), undefined).total, 3);
});

test('area: million formatting and the page-size limit of the public API', () => {
  assert.match(formatMillion(10200000), /^10[.,]2 triệu$/);
  assert.match(formatMillion(5e6), /^5 triệu$/);
  assert.equal(SAMPLE_SIZE, 50);
});

// ---- price-assist ----
const a = load('src/lib/price-assist.ts');
const range = { estimate: 4_000_000, low: 3_500_000, high: 4_500_000 };

test('assist: pricePosition without suggestion or price', () => {
  assert.equal(a.pricePosition(4e6, null), null);
  assert.equal(a.pricePosition(0, range), null);
  assert.equal(a.pricePosition(NaN, range), null);
});

test('assist: pricePosition below / inside / above, edges are inside', () => {
  assert.equal(a.pricePosition(3_000_000, range).position, 'below');
  assert.equal(a.pricePosition(3_500_000, range).position, 'inside');
  assert.equal(a.pricePosition(4_500_000, range).position, 'inside');
  assert.equal(a.pricePosition(5_000_000, range).position, 'above');
  assert.equal(a.pricePosition(5_000_000, range).percent, 25);
  const p = a.pricePosition(4e6, range);
  assert.equal(p.percent, 0);
  assert.ok(p.rangeStart < p.marker && p.marker < p.rangeEnd);
});

test('assist: priceCheckMessage never claims outcomes', () => {
  assert.equal(
    a.priceCheckMessage(a.pricePosition(5e6, range)),
    'Giá bạn nhập cao hơn khoảng giá gợi ý, cao hơn giá gợi ý khoảng 25%.'
  );
  assert.match(a.priceCheckMessage(a.pricePosition(3e6, range)), /thấp hơn/);
  assert.match(a.priceCheckMessage(a.pricePosition(4e6, range)), /gần đúng/);
  assert.match(a.priceCheckMessage(a.pricePosition(4.2e6, range)), /nằm trong khoảng giá gợi ý/);
});

test('assist: typo guard both directions and negatives', () => {
  assert.equal(a.typoSuggestion(40_000_000, range), 4_000_000);
  assert.equal(a.typoSuggestion(400_000, range), 4_000_000);
  assert.equal(a.typoSuggestion(12_000_000, range), null);
  assert.equal(a.typoSuggestion(4_100_000, range), null);
  assert.equal(a.typoSuggestion(40_000_000, null), null);
  assert.equal(
    a.typoQuestion(39_000_000, 3_900_000),
    'Bạn muốn nhập 3.900.000 thay vì 39.000.000?'
  );
});

test('assist: explainFactors labels, ordering, unknown keys, empty', () => {
  assert.deepEqual(a.explainFactors([]), []);
  assert.deepEqual(a.explainFactors(null), []);
  const out = a.explainFactors([
    { key: 'kitchen', deltaVnd: 200000 },
    { key: 'mystery', deltaVnd: 9e6 },
    { key: 'furnishing', deltaVnd: 400000 },
    { key: 'window', deltaVnd: 0 },
  ]);
  assert.deepEqual(
    out.map((f) => f.key),
    ['furnishing', 'kitchen']
  );
  assert.equal(out[0].label, 'Nâng nội thất lên Đầy đủ nội thất');
  assert.equal(out[0].amount, '+0,4 triệu');
  assert.equal(a.formatDeltaMillion(1_000_000), '+1 triệu');
  assert.equal(a.formatDeltaMillion(20_000), '+0,02 triệu');
});

test('assist: median odd and even counts', () => {
  assert.equal(a.median([]), null);
  assert.equal(a.median([5, 1, 3]), 3);
  assert.equal(a.median([4, 1, 3, 2]), 3);
  assert.equal(a.median([7]), 7);
});

test('assist: month and source line', () => {
  assert.equal(a.formatMonth('2026-11-05T10:00:00Z'), '11/2026');
  assert.equal(a.formatMonth('garbage'), null);
  assert.equal(a.formatMonth(null), null);
  assert.equal(
    a.sourceLine('2026-11-05T10:00:00Z', 9.7),
    'Cập nhật tháng 11/2026 · sai số trung bình trên tập kiểm tra khoảng 10% · tham khảo từ dữ liệu mô phỏng'
  );
  assert.equal(a.sourceLine(undefined, undefined), 'tham khảo từ dữ liệu mô phỏng');
});

test('assist: noSuggestionReason priority and loading state', () => {
  const ok = { unit: 'MONTH', area: 20, hasLocation: true, failure: null };
  assert.equal(a.noSuggestionReason(ok), null);
  assert.equal(
    a.noSuggestionReason({ ...ok, unit: 'PERSON_MONTH' }),
    'Giá tính theo người hiện chưa có gợi ý'
  );
  assert.equal(a.noSuggestionReason({ ...ok, area: 0 }), 'Nhập diện tích để xem giá gợi ý');
  assert.equal(a.noSuggestionReason({ ...ok, hasLocation: false }), a.LOCATION_HINT);
  assert.equal(
    a.noSuggestionReason({ ...ok, failure: 'outside' }),
    'Giá gợi ý hiện chỉ hỗ trợ khu vực TP.HCM'
  );
  assert.match(
    a.noSuggestionReason({ ...ok, failure: 'unavailable' }),
    /Bạn vẫn có thể nhập giá và đăng tin bình thường/
  );
});

test('assist: failureKind and HCMC box', () => {
  assert.equal(a.failureKind({ response: { status: 422 } }), 'unsupported');
  assert.equal(a.failureKind({ code: 'ECONNABORTED' }), 'unavailable');
  assert.equal(a.failureKind(null), 'unavailable');
  assert.equal(a.isInHcmc(10.77, 106.69), true);
  assert.equal(a.isInHcmc(21.03, 105.85), false);
});

// ---- price-suggestion ----
const { toPriceRequest } = load(
  'src/lib/price-suggestion.ts',
  axiosMock(async () => ({}))
);
const address = { wardId: '7948', latitude: 10.77, longitude: 106.69 };
const room = {
  category: 'ROOM',
  areaM2: 20,
  pricing: { unit: 'ROOM_MONTH' },
  amenityCodes: ['WIFI'],
  roomDetail: {
    furnishingStatus: 'BASIC',
    restroomType: 'PRIVATE',
    kitchenType: 'NONE',
    balconyType: 'NONE',
    hasWindow: true,
    hasMezzanine: false,
    parkingPolicy: 'FREE',
    floorNumber: null,
    maxOccupants: 2,
  },
};

test('suggestion: room payload becomes a price request with Core field names', () => {
  const request = toPriceRequest(room, address);
  assert.equal(request.category, 'ROOM');
  assert.equal(request.area_m2, 20);
  assert.equal(request.lat, 10.77);
  assert.equal(request.ward_id, '7948');
  assert.equal(request.price_unit, 'ROOM_MONTH');
  assert.equal(request.bedroom_count, undefined);
  assert.equal(toPriceRequest(room, { ...address, wardId: null }), null);
  assert.ok(!('floor_number' in request));
});

test('suggestion: no hint without coordinates or for per-person pricing', () => {
  assert.equal(toPriceRequest(room, null), null);
  assert.equal(toPriceRequest(room, { latitude: null, longitude: 1 }), null);
  assert.equal(toPriceRequest({ ...room, pricing: { unit: 'PERSON_MONTH' } }, address), null);
});

test('suggestion: estimate and explain post to their endpoints with an 8 s timeout', async () => {
  const calls = [];
  let fail = false;
  const mod = load(
    'src/lib/price-suggestion.ts',
    axiosMock(async (url, body, cfg) => {
      calls.push({ url, body, cfg });
      if (fail) throw new Error('timeout');
      return { data: { result: { estimate: 1, factors: [{ key: 'kitchen', deltaVnd: 1 }] } } };
    })
  );
  const signal = new AbortController().signal;
  assert.equal((await mod.fetchPriceSuggestion({ a: 1 }, signal)).estimate, 1);
  assert.equal(calls[0].url, '/api/v1/ai/price/estimate');
  assert.deepEqual(calls[0].cfg, { signal, timeout: 8000 });
  const ok = await mod.fetchPriceExplain({ a: 1 }, signal);
  assert.equal(calls[1].url, '/api/v1/ai/price/explain');
  assert.deepEqual(calls[1].body, { a: 1 });
  assert.equal(ok.factors[0].key, 'kitchen');
  fail = true;
  await assert.rejects(mod.fetchPriceExplain({ a: 1 }, signal), /timeout/);
});

// ---- price-insight (real toPriceRequest, fake network) ----
const suggestion = load(
  'src/lib/price-suggestion.ts',
  axiosMock(async () => ({}))
);
let fetcher = async () => ({
  estimate: 4e6,
  low: 3.5e6,
  high: 4.3e6,
  pricePerM2: 1,
  marginPercent: 10.4,
  trainedAt: '2026-11-05T00:00:00Z',
});
let calls = 0;
const insight = load('src/lib/price-insight.ts', {
  '@/lib/price-suggestion': {
    toPriceRequest: suggestion.toPriceRequest,
    fetchPriceSuggestion: (body, signal) => {
      calls++;
      return fetcher(body, signal);
    },
  },
});

// Mobile ListingDetail shape: amenities carry only {code,name}, status is a plain string.
const base = {
  id: 'l1',
  status: 'PUBLISHED',
  areaM2: 25,
  address: { wardId: '7948', latitude: 10.77, longitude: 106.69 },
  amenities: [{ code: 'WIFI', name: 'Wifi' }],
  customAmenities: [],
  pricing: { amount: 4e6, unit: 'MONTH' },
};
const detailRoom = {
  ...base,
  category: 'ROOM',
  pricing: { amount: 4e6, unit: 'ROOM_MONTH' },
  roomDetail: {
    furnishingStatus: 'BASIC',
    restroomType: 'PRIVATE',
    kitchenType: 'NONE',
    balconyType: 'NONE',
    hasWindow: true,
    hasMezzanine: false,
    parkingPolicy: 'FREE',
    floorNumber: 3,
    maxOccupants: 2,
  },
};
const detailApartment = {
  ...base,
  id: 'l2',
  category: 'APARTMENT',
  apartmentDetail: {
    floorNumber: 8,
    buildingTotalFloors: 20,
    bedroomCount: 2,
    bathroomCount: 2,
    furnishingStatus: 'FULLY_FURNISHED',
    maxOccupants: 4,
  },
};
const detailHouse = {
  ...base,
  id: 'l3',
  category: 'HOUSE',
  houseDetail: {
    landAreaM2: 60,
    totalFloors: 3,
    frontageWidthM: 5,
    hasGarage: true,
    hasRooftop: false,
    bedroomCount: 3,
    bathroomCount: 3,
    furnishingStatus: 'UNFURNISHED',
  },
};

beforeEach(() => {
  insight.clearPriceInsightCache();
  calls = 0;
});

test('insight: request mapping for room, apartment and house', () => {
  for (const item of [detailRoom, detailApartment, detailHouse]) {
    const req = insight.toDetailPriceRequest(item);
    assert.deepEqual(req, {
      category: item.category,
      ward_id: '7948',
      price_unit: item.pricing.unit,
      area_m2: item.areaM2,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: (item.roomDetail ?? item.apartmentDetail ?? item.houseDetail)
        .furnishingStatus,
    });
  }
});

test('cached price is invalidated on ward change or removal', async () => {
  const listing = detailRoom;
  await insight.loadPriceInsight(listing);
  await insight.loadPriceInsight({ ...listing, address: { ...listing.address, wardId: '28428' } });
  assert.equal(calls, 2);
  assert.equal(await insight.loadPriceInsight({ ...listing, address: null }), null);
});

test('insight: ineligible listings give no request', () => {
  assert.equal(insight.toDetailPriceRequest({ ...detailRoom, address: null }), null);
  assert.equal(
    insight.toDetailPriceRequest({ ...detailRoom, address: { latitude: 1, longitude: null } }),
    null
  );
  assert.equal(
    insight.toDetailPriceRequest({ ...detailRoom, pricing: { amount: 1, unit: 'PERSON_MONTH' } }),
    null
  );
  assert.equal(insight.toDetailPriceRequest({ ...detailRoom, areaM2: 0 }), null);
  assert.equal(insight.toDetailPriceRequest({ ...detailRoom, status: 'RESERVED' }), null);
  assert.equal(
    insight.toDetailPriceRequest({ ...detailRoom, category: 'OFFICE', roomDetail: null }),
    null
  );
});

test('insight: badge classification incl. edges', () => {
  assert.equal(insight.classifyPrice(3_499_999, 3.5e6, 4.3e6), 'LOW');
  assert.equal(insight.classifyPrice(3.5e6, 3.5e6, 4.3e6), 'FAIR');
  assert.equal(insight.classifyPrice(4.3e6, 3.5e6, 4.3e6), 'FAIR');
  assert.equal(insight.classifyPrice(4_300_001, 3.5e6, 4.3e6), 'HIGH');
});

test('insight: formatting helpers', () => {
  assert.equal(insight.formatRange(3.5e6, 4.3e6), '3,5 – 4,3 triệu/tháng');
  assert.equal(insight.formatRange(3e6, 4e6), '3 – 4 triệu/tháng');
  assert.equal(insight.formatTrainedMonth('2026-11-05T00:00:00Z'), '11/2026');
  assert.equal(insight.formatTrainedMonth('nope'), null);
  assert.equal(insight.barPosition(3.5e6, 3.5e6, 4.3e6), 25);
  assert.equal(insight.barPosition(4.3e6, 3.5e6, 4.3e6), 75);
  assert.equal(insight.barPosition(99e6, 3.5e6, 4.3e6), 100);
  assert.equal(insight.PRICE_INSIGHT_TTL_MS, 600000);
  assert.equal(insight.PRICE_INSIGHT_TIMEOUT_MS, 8000);
});

test('insight: one call per listing within TTL, new call after expiry', async () => {
  const t0 = 1_000_000;
  assert.equal((await insight.loadPriceInsight(detailRoom, 8000, t0)).low, 3.5e6);
  await insight.loadPriceInsight(detailRoom, 8000, t0 + 9 * 60_000);
  assert.equal(calls, 1);
  await insight.loadPriceInsight(detailRoom, 8000, t0 + 10 * 60_000);
  assert.equal(calls, 2);
});

test('insight: concurrent loads share one call; ineligible never calls', async () => {
  await Promise.all([insight.loadPriceInsight(detailRoom), insight.loadPriceInsight(detailRoom)]);
  assert.equal(calls, 1);
  assert.equal(await insight.loadPriceInsight({ ...detailRoom, id: 'x', areaM2: 0 }), null);
  assert.equal(calls, 1);
});

test('insight: failures return null without throwing and are cached too', async () => {
  fetcher = async () => {
    throw new Error('500');
  };
  assert.equal(await insight.loadPriceInsight(detailRoom), null);
  assert.equal(await insight.loadPriceInsight(detailRoom), null);
  assert.equal(calls, 1);
  insight.clearPriceInsightCache();
  fetcher = () => new Promise(() => {});
  assert.equal(await insight.loadPriceInsight(detailRoom, 20), null);
  insight.clearPriceInsightCache();
  fetcher = async () => ({ low: 5, high: 1, marginPercent: 1 });
  assert.equal(await insight.loadPriceInsight(detailRoom), null);
});

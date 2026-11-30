/* global __dirname */
// Mobile price libs must give the same numbers, thresholds and Vietnamese wording as web.
// GOLDEN was recorded by running the WEB libs (hs-web-app/lib/price-*.ts) over run() below, so this repo never needs web to pass;
// when ../hs-web-app/lib exists the same matrix is also executed live against web.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

const MOBILE_ROOT = path.join(__dirname, '..');
const WEB_ROOT = path.join(MOBILE_ROOT, '..', 'hs-web-app');
const hasWeb = fs.existsSync(path.join(WEB_ROOT, 'lib', 'price-assist.ts'));

// root + prefix: where '@/x' lives ('src/' on mobile, '' on web).
function loadAll(root, prefix) {
  const cache = new Map();
  const mocks = { '@/lib/axios-client': { __esModule: true, default: { post: async () => ({}) } } };
  const get = (rel) => {
    if (cache.has(rel)) return cache.get(rel).exports;
    const source = ts.transpileModule(fs.readFileSync(path.join(root, rel), 'utf8'), {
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
          ? get(`${prefix}${name.slice(2)}.ts`)
          : require(name);
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(
      resolve,
      mod,
      mod.exports
    );
    return mod.exports;
  };
  const lib = (n) => get(`${prefix}lib/${n}.ts`);
  return {
    area: lib('price-area'),
    assist: lib('price-assist'),
    insight: lib('price-insight'),
    sugg: lib('price-suggestion'),
  };
}

// ---- fixtures: same listings in the web shape and in the mobile shape ----
// Web: CreateListingRequest / ListingDetailResponse. Mobile: buildCreateListingPayload output / ListingDetail.
const coords = { latitude: 10.77, longitude: 106.69 };
const roomDetail = {
  roomCode: 'P101',
  floorNumber: 3,
  restroomType: 'PRIVATE',
  kitchenType: 'SHARED',
  hasWindow: true,
  balconyType: 'NONE',
  hasMezzanine: true,
  furnishingStatus: 'BASIC',
  accessType: 'PRIVATE',
  maxOccupants: 2,
  maxVehicles: null,
  parkingPolicy: 'PAID',
};
const apartmentDetail = {
  projectName: 'Vinhomes',
  floorNumber: 12,
  buildingTotalFloors: 30,
  bedroomCount: 2,
  bathroomCount: 2,
  livingRoomCount: null,
  furnishingStatus: 'FULLY_FURNISHED',
  maxOccupants: 4,
};
const houseDetail = {
  landAreaM2: 60,
  frontageWidthM: 5,
  totalFloors: 3,
  bedroomCount: 3,
  bathroomCount: 3,
  hasRooftop: false,
  hasGarage: true,
  furnishingStatus: 'UNFURNISHED',
  maxOccupants: null,
};
const pricing = (unit) => ({
  amount: 6000000,
  currency: 'VND',
  unit,
  negotiable: false,
  depositType: 'NONE',
});
const create = (extra, category, area, unit, detailKey, detail, codes) => ({
  title: 'T',
  category,
  areaM2: area,
  pricing: pricing(unit),
  [detailKey]: detail,
  amenityCodes: codes,
  customAmenities: [],
  ...extra,
});
const webCreate = (...args) =>
  create({ submissionAction: 'SAVE_DRAFT', furnishings: [], charges: [] }, ...args);
const mobileCreate = (...args) =>
  create(
    { policies: [], id: null, viewingDays: [], viewingSlots: [], addressSource: { type: 'NEW' } },
    ...args
  );
const webDetail = (c) => ({
  id: 'l1',
  slug: 's',
  status: 'PUBLISHED',
  active: true,
  version: 1,
  category: c.category,
  areaM2: c.areaM2,
  pricing: c.pricing,
  apartmentDetail: c.apartmentDetail ?? null,
  houseDetail: c.houseDetail ?? null,
  roomDetail: c.roomDetail ?? null,
  amenities: (c.amenityCodes ?? []).map((code, sortOrder) => ({ code, name: code, sortOrder })),
  address: { ...coords, refId: 'x' },
});
const mobileDetail = (c) => ({
  id: 'l1',
  status: 'PUBLISHED',
  subtype: 'x',
  rentalMode: 'x',
  category: c.category,
  areaM2: c.areaM2,
  pricing: c.pricing,
  apartmentDetail: c.apartmentDetail ?? null,
  houseDetail: c.houseDetail ?? null,
  roomDetail: c.roomDetail ?? null,
  amenities: (c.amenityCodes ?? []).map((code) => ({ code, name: code })),
  address: { ...coords, refId: 'x', display: 'x', latitude: coords.latitude },
});
const fixtures = (mk) => ({
  room: mk('ROOM', 20, 'ROOM_MONTH', 'roomDetail', roomDetail, ['WIFI', 'AIR_CONDITIONER']),
  apartment: mk('APARTMENT', 55, 'MONTH', 'apartmentDetail', apartmentDetail, ['ELEVATOR']),
  house: mk('HOUSE', 90, 'MONTH', 'houseDetail', houseDetail, []),
});
const SHAPES = {
  web: { create: fixtures(webCreate), detail: (c) => webDetail(c) },
  mobile: { create: fixtures(mobileCreate), detail: (c) => mobileDetail(c) },
};

// MATRIX-START (the golden generator evaluates exactly this function against the web libs)
function run(L, F) {
  const { area, assist: s, insight: i, sugg } = L;
  const monthly = (...p) => p.map((priceAmount) => ({ priceAmount, priceUnit: 'MONTH' }));
  const out = {};

  const areaCases = {
    odd: [monthly(5, 1, 3, 2, 4)],
    even: [monthly(8, 1, 7, 2, 6, 3, 5, 4)],
    units: [
      [
        ...monthly(3e6, 4e6, 5e6),
        { priceAmount: 9e5, priceUnit: 'PERSON_MONTH' },
        { priceAmount: 40000, priceUnit: 'M2_MONTH' },
        { priceAmount: 0, priceUnit: 'MONTH' },
        { priceAmount: -5, priceUnit: 'MONTH' },
        { priceAmount: null, priceUnit: 'ROOM_MONTH' },
        { priceAmount: '7000000', priceUnit: 'MONTH' },
        { priceAmount: NaN, priceUnit: 'MONTH' },
        { priceAmount: 6e6, priceUnit: 'ROOM_MONTH' },
        { priceAmount: 6e6, priceUnit: null },
      ],
    ],
    empty: [[]],
    two: [monthly(3e6, 4e6)],
    twoPlusPerson: [[...monthly(3e6, 4e6), { priceAmount: 9e5, priceUnit: 'PERSON_MONTH' }]],
    same: [monthly(2e6, 2e6, 2e6, 2e6)],
    three: [monthly(1, 2, 3)],
  };
  out.summarize = {};
  for (const [name, [items]] of Object.entries(areaCases))
    out.summarize[name] = [undefined, null, 0, 2, 3, 120, NaN, 'x'].map((t) =>
      area.summarizeAreaPrices(items, t)
    );
  out.formatMillion = [0, 1e5, 999999, 5e6, 10200000, 10250000, 12345678, 1234567890, 1e9].map(
    area.formatMillion
  );
  out.areaConstants = [area.MIN_LISTINGS, area.SAMPLE_SIZE, area.CATEGORY_API];

  const ranges = [
    { estimate: 4e6, low: 3.5e6, high: 4.5e6 },
    { estimate: 4e6, low: 4e6, high: 4e6 },
    { estimate: 0, low: 1, high: 2 },
    null,
  ];
  const prices = [
    NaN,
    0,
    -1,
    4e5,
    1.2e6,
    2.9e6,
    3e6,
    3.5e6,
    3.9e6,
    4e6,
    4.2e6,
    4.5e6,
    4.6e6,
    5e6,
    12e6,
    39e6,
    4e7,
  ];
  out.position = ranges.map((r) =>
    prices.map((p) => {
      const pos = s.pricePosition(p, r);
      return [pos, pos && s.priceCheckMessage(pos)];
    })
  );
  out.typo = ranges.map((r) =>
    prices.map((p) => {
      const c = s.typoSuggestion(p, r);
      return [c, c && s.typoQuestion(p, c)];
    })
  );
  out.typoQuestion = [
    [39e6, 3.9e6],
    [1234567, 123457],
    [400000, 4e6],
  ].map(([p, c]) => s.typoQuestion(p, c));

  const keys = [
    'furnishing',
    'restroom',
    'kitchen',
    'balcony',
    'window',
    'mezzanine',
    'elevator',
    'air_conditioner',
  ];
  out.factors = [
    [],
    null,
    undefined,
    'nope',
    [
      { key: 'kitchen', deltaVnd: 2e5 },
      { key: 'mystery', deltaVnd: 9e6 },
      { key: 'furnishing', deltaVnd: 4e5 },
    ],
    [
      { key: 'window', deltaVnd: 0 },
      { key: 'window', deltaVnd: -3 },
      { key: 'window', deltaVnd: NaN },
      null,
    ],
    [...keys, 'swimming_pool', 'garage', 'rooftop'].map((key, n) => ({
      key,
      deltaVnd: 1e5 * (n + 1) + 7,
    })),
  ].map((f) => s.explainFactors(f));
  out.deltaMillion = [0, 100, 4999, 5e4, 2e4, 4e5, 1e6, 1.25e6, 1.96e6, 3.95e6, 1e9, -1e5].map(
    s.formatDeltaMillion
  );
  out.median = [
    [],
    [7],
    [5, 1, 3],
    [4, 1, 3, 2],
    [1, 2],
    [1.5, 2.5],
    [NaN, 2, 4],
    [10, 20, 30, 41],
  ].map(s.median);
  out.formatMonth = [
    '2026-11-05T10:00:00Z',
    '2026-12-31T23:59:59Z',
    '2026-01-01T00:00:00Z',
    'garbage',
    '',
    null,
    undefined,
  ].map(s.formatMonth);
  out.sourceLine = [
    [undefined, undefined],
    [null, null],
    ['2026-11-05T10:00:00Z', undefined],
    ['2026-11-05T10:00:00Z', 9.7],
    ['2026-11-05T10:00:00Z', 9.4],
    [undefined, 10.5],
    ['bad', 0],
    ['bad', NaN],
  ].map(([t, m]) => s.sourceLine(t, m));
  out.isInHcmc = [
    [10.77, 106.69],
    [10.3, 106.3],
    [11.3, 107.3],
    [10.29, 106.69],
    [11.31, 106.69],
    [10.77, 106.29],
    [10.77, 107.31],
    [21.03, 105.85],
  ].map(([a, b]) => s.isInHcmc(a, b));
  out.failureKind = [
    { response: { status: 422 } },
    { response: { status: 500 } },
    { response: {} },
    { code: 'ECONNABORTED' },
    null,
    undefined,
    'x',
  ].map(s.failureKind);
  out.reason = [];
  for (const unit of [undefined, null, '', 'MONTH', 'ROOM_MONTH', 'PERSON_MONTH', 'M2_MONTH'])
    for (const a of [0, -1, NaN, 20])
      for (const hasLocation of [false, true])
        for (const failure of [null, 'outside', 'unavailable'])
          out.reason.push(s.noSuggestionReason({ unit, area: a, hasLocation, failure }));
  out.locationHint = s.LOCATION_HINT;
  out.formatVnd = [0, 1, 999, 1000, 1234567, 39e6, 1234567.6, 4e9, -1234].map(s.formatVnd);

  out.classify = [
    [3499999, 3.5e6, 4.3e6],
    [3.5e6, 3.5e6, 4.3e6],
    [4e6, 3.5e6, 4.3e6],
    [4.3e6, 3.5e6, 4.3e6],
    [4300001, 3.5e6, 4.3e6],
    [5, 5, 5],
    [4, 5, 5],
    [6, 5, 5],
  ].map(([p, l, h]) => i.classifyPrice(p, l, h));
  const bars = [
    [3.5e6, 3.5e6, 4.3e6],
    [4.3e6, 3.5e6, 4.3e6],
    [3.9e6, 3.5e6, 4.3e6],
    [0, 3.5e6, 4.3e6],
    [99e6, 3.5e6, 4.3e6],
    [3e6, 3e6, 3e6],
    [2.9e6, 3e6, 3e6],
    [3.5e6, 3e6, 3e6],
    [1, 0, 0],
    [5, 10, 4],
    [5e6, 6e6, 4e6],
  ];
  out.bar = bars.map(([p, l, h]) => i.barPosition(p, l, h));
  out.formatRange = [
    [3.5e6, 4.3e6],
    [3e6, 4e6],
    [3.04e6, 3.96e6],
    [12345678, 15e6],
    [0, 0],
    [999999, 1e6],
  ].map(([l, h]) => i.formatRange(l, h));
  out.trainedMonth = [
    '2026-11-05T00:00:00Z',
    '2026-12-31T23:59:59Z',
    '2027-01-01T00:00:00Z',
    'nope',
    '',
  ].map(i.formatTrainedMonth);
  out.insightConstants = [i.PRICE_INSIGHT_TTL_MS, i.PRICE_INSIGHT_TIMEOUT_MS];

  // AI request: ineligible cases and the three categories.
  const req = (c, a) => sugg.toPriceRequest(c, a);
  const { room, apartment, house } = F.create;
  out.request = {
    room: req(room, coords),
    apartment: req(apartment, coords),
    house: req(house, coords),
    noAddress: [req(room, null), req(room, undefined), req(room, {})],
    badCoords: [
      req(room, { latitude: null, longitude: 1 }),
      req(room, { latitude: 1, longitude: null }),
      req(room, { latitude: '10', longitude: 106 }),
    ],
    zeroLat: req(room, { latitude: 0, longitude: 0 }),
    unit: ['PERSON_MONTH', 'M2_MONTH', 'SEAT_MONTH', undefined].map((unit) =>
      req({ ...room, pricing: { unit } }, coords)
    ),
    area: [0, -3, NaN, undefined].map((areaM2) => req({ ...room, areaM2 }, coords)),
    noDetail: req({ ...room, roomDetail: null, category: 'OFFICE' }, coords),
    noCodes: req({ ...room, amenityCodes: undefined }, coords),
  };
  const det = (c, patch) => i.toDetailPriceRequest({ ...F.detail(c), ...patch });
  out.detailRequest = {
    room: det(room),
    apartment: det(apartment),
    house: det(house),
    notPublished: ['DRAFT', 'RESERVED', 'PENDING_REVIEW', undefined].map((status) =>
      det(room, { status })
    ),
    noAddress: [null, undefined, {}, { latitude: 1, longitude: null }].map((address) =>
      det(room, { address })
    ),
    unit: ['PERSON_MONTH', 'M2_MONTH'].map((unit) => det(room, { pricing: { unit } })),
    area: det(room, { areaM2: 0 }),
    unsupported: det(room, { category: 'OFFICE', roomDetail: null }),
    noAmenities: [det(room, { amenities: [] }), det(room, { amenities: undefined })],
  };
  return out;
}
// MATRIX-END

const GOLDEN = {
  summarize: {
    odd: [
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 120, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
      { count: 5, total: 5, median: 3, low: 2, high: 4, min: 1, max: 5 },
    ],
    even: [
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 120, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
      { count: 8, total: 8, median: 4.5, low: 2, high: 6, min: 1, max: 8 },
    ],
    units: [
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 120,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
      {
        count: 4,
        total: 4,
        median: 4500000,
        low: 3000000,
        high: 5000000,
        min: 3000000,
        max: 6000000,
      },
    ],
    empty: [null, null, null, null, null, null, null, null],
    two: [null, null, null, null, null, null, null, null],
    twoPlusPerson: [null, null, null, null, null, null, null, null],
    same: [
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 120,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
      {
        count: 4,
        total: 4,
        median: 2000000,
        low: 2000000,
        high: 2000000,
        min: 2000000,
        max: 2000000,
      },
    ],
    three: [
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 120, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
      { count: 3, total: 3, median: 2, low: 1, high: 3, min: 1, max: 3 },
    ],
  },
  formatMillion: [
    '0 triệu',
    '0,1 triệu',
    '1 triệu',
    '5 triệu',
    '10,2 triệu',
    '10,3 triệu',
    '12,3 triệu',
    '1.234,6 triệu',
    '1.000 triệu',
  ],
  areaConstants: [3, 50, { house: 'HOUSE', apartment: 'APARTMENT', room: 'ROOM' }],
  position: [
    [
      [null, null],
      [null, null],
      [null, null],
      [
        { position: 'below', percent: 90, marker: 0, rangeStart: 67.4, rangeEnd: 89.1 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 90%.',
      ],
      [
        { position: 'below', percent: 70, marker: 0, rangeStart: 60.5, rangeEnd: 86.8 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 70%.',
      ],
      [
        { position: 'below', percent: 28, marker: 0, rangeStart: 28.6, rangeEnd: 76.2 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 28%.',
      ],
      [
        { position: 'below', percent: 25, marker: 0, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 25%.',
      ],
      [
        { position: 'inside', percent: 13, marker: 25, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp (chênh khoảng 13% so với giá gợi ý).',
      ],
      [
        { position: 'inside', percent: 3, marker: 45, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp (chênh khoảng 3% so với giá gợi ý).',
      ],
      [
        { position: 'inside', percent: 0, marker: 50, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp, gần đúng giá gợi ý.',
      ],
      [
        { position: 'inside', percent: 5, marker: 60, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp (chênh khoảng 5% so với giá gợi ý).',
      ],
      [
        { position: 'inside', percent: 13, marker: 75, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp (chênh khoảng 13% so với giá gợi ý).',
      ],
      [
        { position: 'above', percent: 15, marker: 80, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 15%.',
      ],
      [
        { position: 'above', percent: 25, marker: 100, rangeStart: 25, rangeEnd: 75 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 25%.',
      ],
      [
        { position: 'above', percent: 200, marker: 100, rangeStart: 5.6, rangeEnd: 16.7 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 200%.',
      ],
      [
        { position: 'above', percent: 875, marker: 100, rangeStart: 1.4, rangeEnd: 4.2 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 875%.',
      ],
      [
        { position: 'above', percent: 900, marker: 100, rangeStart: 1.4, rangeEnd: 4.1 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 900%.',
      ],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [
        { position: 'below', percent: 90, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 90%.',
      ],
      [
        { position: 'below', percent: 70, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 70%.',
      ],
      [
        { position: 'below', percent: 28, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 28%.',
      ],
      [
        { position: 'below', percent: 25, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 25%.',
      ],
      [
        { position: 'below', percent: 13, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 13%.',
      ],
      [
        { position: 'below', percent: 3, marker: 0, rangeStart: 100, rangeEnd: 100 },
        'Giá bạn nhập thấp hơn khoảng giá thường gặp, thấp hơn giá gợi ý khoảng 3%.',
      ],
      [
        { position: 'inside', percent: 0, marker: 50, rangeStart: 50, rangeEnd: 50 },
        'Giá bạn nhập nằm trong khoảng giá thường gặp, gần đúng giá gợi ý.',
      ],
      [
        { position: 'above', percent: 5, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 5%.',
      ],
      [
        { position: 'above', percent: 13, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 13%.',
      ],
      [
        { position: 'above', percent: 15, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 15%.',
      ],
      [
        { position: 'above', percent: 25, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 25%.',
      ],
      [
        { position: 'above', percent: 200, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 200%.',
      ],
      [
        { position: 'above', percent: 875, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 875%.',
      ],
      [
        { position: 'above', percent: 900, marker: 100, rangeStart: 0, rangeEnd: 0 },
        'Giá bạn nhập cao hơn khoảng giá thường gặp, cao hơn giá gợi ý khoảng 900%.',
      ],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ],
  ],
  typo: [
    [
      [null, null],
      [null, null],
      [null, null],
      [4000000, 'Bạn muốn nhập 4.000.000 thay vì 400.000?'],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [3900000, 'Bạn muốn nhập 3.900.000 thay vì 39.000.000?'],
      [4000000, 'Bạn muốn nhập 4.000.000 thay vì 40.000.000?'],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [4000000, 'Bạn muốn nhập 4.000.000 thay vì 400.000?'],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [3900000, 'Bạn muốn nhập 3.900.000 thay vì 39.000.000?'],
      [4000000, 'Bạn muốn nhập 4.000.000 thay vì 40.000.000?'],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ],
    [
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ],
  ],
  typoQuestion: [
    'Bạn muốn nhập 3.900.000 thay vì 39.000.000?',
    'Bạn muốn nhập 123.457 thay vì 1.234.567?',
    'Bạn muốn nhập 4.000.000 thay vì 400.000?',
  ],
  factors: [
    [],
    [],
    [],
    [],
    [
      { key: 'furnishing', label: 'Nâng nội thất lên Đầy đủ nội thất', amount: '+0,4 triệu' },
      { key: 'kitchen', label: 'Có bếp riêng', amount: '+0,2 triệu' },
    ],
    [],
    [
      { key: 'rooftop', label: 'Có sân thượng', amount: '+1,1 triệu' },
      { key: 'garage', label: 'Có chỗ để ô tô (gara)', amount: '+1 triệu' },
      { key: 'swimming_pool', label: 'Có hồ bơi', amount: '+0,9 triệu' },
      { key: 'air_conditioner', label: 'Có máy lạnh', amount: '+0,8 triệu' },
      { key: 'elevator', label: 'Có thang máy', amount: '+0,7 triệu' },
      { key: 'mezzanine', label: 'Có gác lửng', amount: '+0,6 triệu' },
      { key: 'window', label: 'Có cửa sổ', amount: '+0,5 triệu' },
      { key: 'balcony', label: 'Có ban công riêng', amount: '+0,4 triệu' },
      { key: 'kitchen', label: 'Có bếp riêng', amount: '+0,3 triệu' },
      { key: 'restroom', label: 'Có nhà vệ sinh riêng', amount: '+0,2 triệu' },
      { key: 'furnishing', label: 'Nâng nội thất lên Đầy đủ nội thất', amount: '+0,1 triệu' },
    ],
  ],
  deltaMillion: [
    '+0,00 triệu',
    '+0,00 triệu',
    '+0,00 triệu',
    '+0,1 triệu',
    '+0,02 triệu',
    '+0,4 triệu',
    '+1 triệu',
    '+1,3 triệu',
    '+2 triệu',
    '+4 triệu',
    '+1000 triệu',
    '+-0,1 triệu',
  ],
  median: [null, 7, 3, 3, 2, 2, 3, 25],
  formatMonth: ['11/2026', '12/2026', '01/2026', null, null, null, null],
  sourceLine: [
    'dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'Cập nhật tháng 11/2026 · dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'Cập nhật tháng 11/2026 · giá thực tế có thể chênh khoảng 10% · dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'Cập nhật tháng 11/2026 · giá thực tế có thể chênh khoảng 9% · dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'giá thực tế có thể chênh khoảng 11% · dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'giá thực tế có thể chênh khoảng 0% · dựa trên giá rao của các tin đang đăng trên HomeSpace',
    'dựa trên giá rao của các tin đang đăng trên HomeSpace',
  ],
  isInHcmc: [true, true, true, false, false, false, false, false],
  failureKind: [
    'outside',
    'unavailable',
    'unavailable',
    'unavailable',
    'unavailable',
    'unavailable',
    'unavailable',
  ],
  reason: [
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    null,
    'Giá gợi ý hiện chỉ hỗ trợ khu vực TP.HCM',
    'Chưa lấy được giá gợi ý lúc này. Bạn vẫn có thể nhập giá và đăng tin bình thường.',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích để xem giá gợi ý',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
    null,
    'Giá gợi ý hiện chỉ hỗ trợ khu vực TP.HCM',
    'Chưa lấy được giá gợi ý lúc này. Bạn vẫn có thể nhập giá và đăng tin bình thường.',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
    'Giá tính theo người hiện chưa có gợi ý',
  ],
  locationHint: 'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.',
  formatVnd: [
    '0',
    '1',
    '999',
    '1.000',
    '1.234.567',
    '39.000.000',
    '1.234.568',
    '4.000.000.000',
    '-1.234',
  ],
  classify: ['LOW', 'FAIR', 'FAIR', 'FAIR', 'HIGH', 'FAIR', 'LOW', 'HIGH'],
  bar: [25, 75, 50, 0, 100, 25, 8.333333333333332, 100, 75, 0, 0],
  formatRange: [
    '3,5 – 4,3 triệu/tháng',
    '3 – 4 triệu/tháng',
    '3 – 4 triệu/tháng',
    '12,3 – 15 triệu/tháng',
    '0 – 0 triệu/tháng',
    '1 – 1 triệu/tháng',
  ],
  trainedMonth: ['11/2026', '12/2026', '01/2027', null, null],
  insightConstants: [600000, 8000],
  request: {
    room: {
      category: 'ROOM',
      area_m2: 20,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'BASIC',
      amenities: ['WIFI', 'AIR_CONDITIONER'],
      bedroom_count: 1,
      bathroom_count: 1,
      max_occupants: 2,
      floor_number: 3,
      restroom_type: 'PRIVATE',
      kitchen_type: 'SHARED',
      balcony_type: 'NONE',
      has_window: true,
      has_mezzanine: true,
      parking_policy: 'PAID',
    },
    apartment: {
      category: 'APARTMENT',
      area_m2: 55,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'FULLY_FURNISHED',
      amenities: ['ELEVATOR'],
      bedroom_count: 2,
      bathroom_count: 2,
      max_occupants: 4,
      floor_number: 12,
      building_total_floors: 30,
    },
    house: {
      category: 'HOUSE',
      area_m2: 90,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'UNFURNISHED',
      amenities: [],
      bedroom_count: 3,
      bathroom_count: 3,
      land_area_m2: 60,
      total_floors: 3,
      frontage_width_m: 5,
      has_garage: true,
      has_rooftop: false,
    },
    noAddress: [null, null, null],
    badCoords: [null, null, null],
    zeroLat: {
      category: 'ROOM',
      area_m2: 20,
      lat: 0,
      lon: 0,
      furnishing_status: 'BASIC',
      amenities: ['WIFI', 'AIR_CONDITIONER'],
      bedroom_count: 1,
      bathroom_count: 1,
      max_occupants: 2,
      floor_number: 3,
      restroom_type: 'PRIVATE',
      kitchen_type: 'SHARED',
      balcony_type: 'NONE',
      has_window: true,
      has_mezzanine: true,
      parking_policy: 'PAID',
    },
    unit: [null, null, null, null],
    area: [null, null, null, null],
    noDetail: null,
    noCodes: {
      category: 'ROOM',
      area_m2: 20,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'BASIC',
      amenities: [],
      bedroom_count: 1,
      bathroom_count: 1,
      max_occupants: 2,
      floor_number: 3,
      restroom_type: 'PRIVATE',
      kitchen_type: 'SHARED',
      balcony_type: 'NONE',
      has_window: true,
      has_mezzanine: true,
      parking_policy: 'PAID',
    },
  },
  detailRequest: {
    room: {
      category: 'ROOM',
      area_m2: 20,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'BASIC',
      amenities: ['WIFI', 'AIR_CONDITIONER'],
      bedroom_count: 1,
      bathroom_count: 1,
      max_occupants: 2,
      floor_number: 3,
      restroom_type: 'PRIVATE',
      kitchen_type: 'SHARED',
      balcony_type: 'NONE',
      has_window: true,
      has_mezzanine: true,
      parking_policy: 'PAID',
    },
    apartment: {
      category: 'APARTMENT',
      area_m2: 55,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'FULLY_FURNISHED',
      amenities: ['ELEVATOR'],
      bedroom_count: 2,
      bathroom_count: 2,
      max_occupants: 4,
      floor_number: 12,
      building_total_floors: 30,
    },
    house: {
      category: 'HOUSE',
      area_m2: 90,
      lat: 10.77,
      lon: 106.69,
      furnishing_status: 'UNFURNISHED',
      amenities: [],
      bedroom_count: 3,
      bathroom_count: 3,
      land_area_m2: 60,
      total_floors: 3,
      frontage_width_m: 5,
      has_garage: true,
      has_rooftop: false,
    },
    notPublished: [null, null, null, null],
    noAddress: [null, null, null, null],
    unit: [null, null],
    area: null,
    unsupported: null,
    noAmenities: [
      {
        category: 'ROOM',
        area_m2: 20,
        lat: 10.77,
        lon: 106.69,
        furnishing_status: 'BASIC',
        amenities: [],
        bedroom_count: 1,
        bathroom_count: 1,
        max_occupants: 2,
        floor_number: 3,
        restroom_type: 'PRIVATE',
        kitchen_type: 'SHARED',
        balcony_type: 'NONE',
        has_window: true,
        has_mezzanine: true,
        parking_policy: 'PAID',
      },
      {
        category: 'ROOM',
        area_m2: 20,
        lat: 10.77,
        lon: 106.69,
        furnishing_status: 'BASIC',
        amenities: [],
        bedroom_count: 1,
        bathroom_count: 1,
        max_occupants: 2,
        floor_number: 3,
        restroom_type: 'PRIVATE',
        kitchen_type: 'SHARED',
        balcony_type: 'NONE',
        has_window: true,
        has_mezzanine: true,
        parking_policy: 'PAID',
      },
    ],
  },
};

// Plain data only: drops undefined / maps NaN to null the same way for both sides.
const plain = (v) => JSON.parse(JSON.stringify(v ?? null));
const mobile = loadAll(MOBILE_ROOT, 'src/');

test('mobile matches the golden output recorded from web (mobile fixtures)', () => {
  assert.deepEqual(plain(run(mobile, SHAPES.mobile)), GOLDEN);
});

test('web-shape fixtures give the same AI request on the mobile libs', () => {
  assert.deepEqual(plain(run(mobile, SHAPES.web)), GOLDEN);
});

test('golden sanity: eligible requests exist and ineligible ones are null', () => {
  for (const k of ['room', 'apartment', 'house']) {
    assert.equal(typeof GOLDEN.request[k].category, 'string');
    assert.equal(typeof GOLDEN.detailRequest[k].category, 'string');
  }
  assert.equal(GOLDEN.request.noDetail, null);
  assert.ok(GOLDEN.detailRequest.notPublished.every((v) => v === null));
  assert.equal(GOLDEN.request.room.bedroom_count, 1);
  assert.ok(!('floor_number' in GOLDEN.request.house));
});

test('live cross-check: web libs and mobile libs agree over the whole matrix', (t) => {
  if (!hasWeb) return t.skip('../hs-web-app/lib not found');
  const web = loadAll(WEB_ROOT, '');
  assert.deepEqual(plain(run(mobile, SHAPES.mobile)), plain(run(web, SHAPES.web)));
  assert.deepEqual(plain(run(mobile, SHAPES.web)), plain(run(web, SHAPES.web)));
  assert.deepEqual(plain(run(web, SHAPES.web)), GOLDEN); // golden is still what web produces today
});

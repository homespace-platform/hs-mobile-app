/* global __dirname */
// Price assist in the listing editor: the real payload builder feeds toPriceRequest, and the
// optional AI calls stay behind the landlord's own taps.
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
  const resolve = (name) => {
    if (name === '@/lib/axios-client') return { default: {} }; // network is never reached here
    if (!name.startsWith('@/')) return require(name);
    return name.endsWith('.json')
      ? require(path.join(ROOT, 'src', name.slice(2)))
      : load(`src/${name.slice(2)}.ts`);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(resolve, mod, mod.exports);
  return mod.exports;
}
const form = load('src/lib/listing-form.ts');
const editor = load('src/lib/listing-editor.ts');
const payload = load('src/lib/listing-payload.ts');
const { toPriceRequest } = load('src/lib/price-suggestion.ts');

const TODAY = form.getTodayDateString();
const address = { refId: 'r', latitude: 10.78, longitude: 106.7, cityId: 'c', wardId: 'w' };

function filled(category) {
  const state = form.createListingForm({ today: TODAY });
  state.basicInfo.category = category;
  Object.assign(state.apartmentDetails, { areaM2: '75', floor: '3' });
  Object.assign(state.houseDetails, {
    totalUsableAreaM2: '180',
    landAreaM2: '200',
    hasGarage: true,
  });
  Object.assign(state.roomDetails, { areaM2: '25', hasLoft: true });
  state.selectedAmenities = ['WIFI'];
  state.pricing.priceMonthly = '5000000';
  state.selectedAddress = address;
  return state;
}

function request(category) {
  const state = filled(category);
  const built = payload.buildCreateListingPayload(
    editor.buildPayloadParams(state, editor.createListingSession(), null, null, 'SAVE_DRAFT', [])
  );
  return { built, req: toPriceRequest(built, state.selectedAddress) };
}

for (const category of ['room', 'apartment', 'house']) {
  test(`${category}: real payload -> AI request`, () => {
    const { built, req } = request(category);
    assert.ok(req, 'request built');
    assert.equal(req.category, category.toUpperCase());
    assert.equal(req.area_m2, built.areaM2);
    assert.equal(req.lat, address.latitude);
    assert.equal(req.lon, address.longitude);
    assert.equal(
      req.furnishing_status,
      (built.apartmentDetail ?? built.houseDetail ?? built.roomDetail).furnishingStatus
    );
    assert.deepEqual(req.amenities, built.amenityCodes);
    assert.ok(!Object.values(req).some((v) => v === null || v === undefined));
    if (category === 'room') {
      assert.equal(req.bedroom_count, 1);
      assert.ok('has_mezzanine' in req && 'restroom_type' in req);
    }
    if (category === 'apartment')
      assert.ok('building_total_floors' in req || 'floor_number' in req);
    if (category === 'house') assert.ok('has_garage' in req && 'land_area_m2' in req);
  });
}

const src = (f) => fs.readFileSync(path.join(ROOT, 'src/components/listing-editor', f), 'utf8');

test('explain and similar lookups start only from the expand / tap handlers', () => {
  const boost = src('PriceBoost.tsx');
  assert.match(boost, /if \(!open\) return;[\s\S]*fetchPriceExplain/);
  assert.equal(boost.match(/fetchPriceExplain\(/g).length, 1);
  const similar = src('SimilarListings.tsx');
  assert.equal(similar.match(/getPublicListingsPage\(/g).length, 1);
  assert.match(similar, /const load = async \(\) =>/);
  assert.match(similar, /onPress=\{load\}/);
  assert.doesNotMatch(similar, /useEffect\([\s\S]*getPublicListingsPage[\s\S]*\}, \[/);
});

test('components stay off price-insight and use no literal colors', () => {
  for (const f of [
    'PriceSuggestion.tsx',
    'PriceCheck.tsx',
    'PriceBoost.tsx',
    'SimilarListings.tsx',
  ]) {
    const text = src(f);
    assert.doesNotMatch(text, /price-insight/, f);
    assert.doesNotMatch(
      text,
      /#[0-9a-fA-F]{3,8}\b|rgba?\(|\b(?:bg|text|border)-(?:red|green|blue|gray|slate|amber|white|black)\b/,
      f
    );
  }
});

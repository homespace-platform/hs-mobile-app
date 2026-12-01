/**
 * Homepage "Tham khảo giá thuê nhà": the trained price model prices a typical unit in the chosen ward.
 * The form starts with the most common values of the category (sent by hs-ai-service); the visitor may change them.
 * Nothing is computed from listings here. No imports on purpose: hs-mobile-app mirrors this file one to one.
 */
export type Category = 'ROOM' | 'APARTMENT' | 'HOUSE';
export type Furnishing =
  'UNFURNISHED' | 'BASIC' | 'PARTIALLY_FURNISHED' | 'FULLY_FURNISHED' | 'LUXURY';

/** What the visitor can change. Bedroom/bathroom counts are null for a room (it is priced by area and furnishing). */
export type AreaForm = {
  areaM2: number;
  bedroomCount: number | null;
  bathroomCount: number | null;
  furnishingStatus: Furnishing;
};
export type PriceAnswer = {
  estimate: number;
  low: number;
  high: number;
  pricePerM2: number;
  marginPercent: number;
  trainedAt: string;
  wardName: string;
  dataNote: string;
};
export type AreaDefaults = {
  wardId: string;
  wardName: string;
  category: Category;
  form: AreaForm;
  answer: PriceAnswer;
};
export type AnswerView = {
  title: string;
  subtitle: string;
  estimateLine: string;
  rangeLine: string;
  perM2Line: string;
  footnote: string;
};

export const MODEL_AREA_TIMEOUT_MS = 8000;
export const WARD_HINT = 'Hãy chọn phường/xã ở thanh trên cùng để xem giá ước tính.';
export const AREA_MIN_M2 = 5;
export const AREA_MAX_M2 = 500;
export const COUNT_MAX = 20;
export const FORM_HINT = 'Đã điền sẵn giá trị phổ biến. Bạn có thể đổi theo nhà của mình.';
export const AREA_LABEL = 'Diện tích (m²)';
export const BEDROOM_LABEL = 'Số phòng ngủ';
export const BATHROOM_LABEL = 'Số phòng tắm';
export const FURNISHING_LABEL = 'Nội thất';
export const AREA_INVALID = `Nhập diện tích từ ${AREA_MIN_M2} đến ${AREA_MAX_M2} m².`;
export const COUNT_INVALID = `Nhập số phòng từ 0 đến ${COUNT_MAX}.`;
export const ANSWER_UNAVAILABLE = 'Chưa tính được giá lúc này. Bạn thử lại sau nhé.';

export const FURNISHING_OPTIONS: { value: Furnishing; label: string }[] = [
  { value: 'UNFURNISHED', label: 'Không nội thất' },
  { value: 'BASIC', label: 'Nội thất cơ bản' },
  { value: 'PARTIALLY_FURNISHED', label: 'Nội thất một phần' },
  { value: 'FULLY_FURNISHED', label: 'Đầy đủ nội thất' },
  { value: 'LUXURY', label: 'Nội thất cao cấp' },
];

const CATEGORIES = ['ROOM', 'APARTMENT', 'HOUSE'];
const FURNISHINGS = FURNISHING_OPTIONS.map((o) => o.value as string);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const count = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= COUNT_MAX;

/** Accepts only an answer that can be shown as is: one malformed field rejects the whole thing. */
export function normalizeAnswer(raw: unknown): PriceAnswer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    !positive(r.estimate) ||
    !positive(r.low) ||
    !positive(r.high) ||
    !(r.low <= r.estimate && r.estimate <= r.high)
  )
    return null;
  if (!positive(r.pricePerM2) || !positive(r.marginPercent)) return null;
  if (typeof r.trainedAt !== 'string' || !/^\d{4}-\d{2}/.test(r.trainedAt)) return null;
  if (typeof r.wardName !== 'string' || !r.wardName.trim()) return null;
  return {
    estimate: r.estimate,
    low: r.low,
    high: r.high,
    pricePerM2: r.pricePerM2,
    marginPercent: r.marginPercent,
    trainedAt: r.trainedAt,
    wardName: r.wardName,
    dataNote: typeof r.dataNote === 'string' ? r.dataNote : '',
  };
}

export function normalizeAreaDefaults(raw: unknown): AreaDefaults | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.wardId !== 'string' ||
    typeof r.wardName !== 'string' ||
    typeof r.category !== 'string' ||
    !CATEGORIES.includes(r.category)
  )
    return null;
  if (
    !positive(r.areaM2) ||
    typeof r.furnishingStatus !== 'string' ||
    !FURNISHINGS.includes(r.furnishingStatus)
  )
    return null;
  const rooms = r.category !== 'ROOM';
  if (
    rooms
      ? !count(r.bedroomCount) || !count(r.bathroomCount)
      : r.bedroomCount != null || r.bathroomCount != null
  )
    return null;
  const answer = normalizeAnswer(r.estimate);
  if (!answer) return null;
  return {
    wardId: r.wardId,
    wardName: r.wardName,
    category: r.category as Category,
    answer,
    form: {
      areaM2: r.areaM2,
      bedroomCount: rooms ? (r.bedroomCount as number) : null,
      bathroomCount: rooms ? (r.bathroomCount as number) : null,
      furnishingStatus: r.furnishingStatus as Furnishing,
    },
  };
}

/** "45", "45,5" or "45.5" -> number; anything else or outside the allowed range -> null. */
export function parseAreaM2(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const value = Number(t);
  return value >= AREA_MIN_M2 && value <= AREA_MAX_M2 ? value : null;
}

/** "2" -> 2; empty, decimals, negatives or above the maximum -> null. */
export function parseCount(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const value = Number(t);
  return value <= COUNT_MAX ? value : null;
}

/** The server explains in plain Vietnamese when values are outside what the model learned (HTTP 422); anything else is a generic notice. */
export function problemMessage(detail: unknown): string {
  return typeof detail === 'string' && detail.trim() !== '' && detail.length <= 400
    ? detail
    : ANSWER_UNAVAILABLE;
}

/** The rent list filters (same ids as the rent page) that match what the visitor just priced. */
export type RentSearch = {
  category: 'house' | 'apartment' | 'room';
  minPrice: number;
  maxPrice: number;
  areaRange: string;
  beds?: string;
  baths?: string;
};

const AREA_BUCKETS: [number, string][] = [
  [30, 'under_30'],
  [50, '30_50'],
  [80, '50_80'],
  [100, '80_100'],
  [150, '100_150'],
  [200, '150_200'],
  [250, '200_250'],
];
/** 69 -> "50_80" (the list's area buckets; a value on a boundary belongs to the upper bucket). */
export function areaRangeId(areaM2: number): string {
  return AREA_BUCKETS.find(([upper]) => areaM2 < upper)?.[1] ?? 'over_250';
}

/**
 * "Search from this range": the filters that reproduce what was priced. The price slider moves in whole millions,
 * so the range is widened to the next whole millions (9,7 to 11,8 becomes 9 to 12). A room has no bedroom/bathroom filter.
 */
export function rentSearchFor(
  category: Category,
  low: number,
  high: number,
  form: AreaForm
): RentSearch {
  const search: RentSearch = {
    category: category.toLowerCase() as RentSearch['category'],
    minPrice: Math.max(0, Math.floor(low / 1e6)),
    maxPrice: Math.min(50, Math.ceil(high / 1e6)) /* rent slider MAX_PRICE */,
    areaRange: areaRangeId(form.areaM2),
  };
  const rooms = (n: number | null) => (n !== null && n >= 1 ? String(Math.min(3, n)) : undefined); // the list offers 1, 2 and 3+
  if (category !== 'ROOM') {
    search.beds = rooms(form.bedroomCount);
    search.baths = rooms(form.bathroomCount);
  }
  return search;
}

/** Query string for the web rent page: "category=apartment&minPrice=9&maxPrice=12&areaRange=50_80&beds=2&baths=2". */
export function rentSearchQuery(search: RentSearch): string {
  return Object.entries(search)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export const SEARCH_BUTTON = 'Tìm tin trong khoảng giá này';

/** The form fields the visitor sees for a category, in order. */
export const formFields = (
  category: Category
): ('area' | 'bedrooms' | 'bathrooms' | 'furnishing')[] =>
  category === 'ROOM' ? ['area', 'furnishing'] : ['area', 'bedrooms', 'bathrooms', 'furnishing'];

/** 247410 -> "247.410" (manual grouping: the same text on every device, no Intl). */
export const formatVnd = (value: number): string =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** 14800000 -> "14,8" (millions, one decimal at most) */
const millions = (value: number): string => String(Math.round(value / 1e5) / 10).replace('.', ',');

export function buildAnswerView(
  a: PriceAnswer,
  categoryLabel: string,
  fallbackWardName: string
): AnswerView {
  const month = `${a.trainedAt.slice(5, 7)}/${a.trainedAt.slice(0, 4)}`;
  return {
    title: `Giá ước tính từ model cho ${a.wardName || fallbackWardName}`,
    subtitle: `Ước tính cho ${categoryLabel} theo các thông tin bên dưới, không phải giá của một tin cụ thể`,
    estimateLine: `Khoảng ${millions(a.estimate)} triệu/tháng`,
    rangeLine: `Thường gặp từ ${millions(a.low)} đến ${millions(a.high)} triệu/tháng`,
    perM2Line: `Khoảng ${formatVnd(a.pricePerM2)} ₫/m²`,
    footnote: `Model học từ giá thuê${a.dataNote === 'simulated' ? ' mô phỏng' : ''} của các tin đăng. Sai số trung bình khoảng ${String(a.marginPercent).replace('.', ',')}%. Cập nhật tháng ${month}.`,
  };
}

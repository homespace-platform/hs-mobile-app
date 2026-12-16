// Pure helpers for the landlord price-assist UI (no React, no I/O) so they can be unit-tested directly.

export type Range = { estimate: number; low: number; high: number };
export type PricePosition = {
  position: 'below' | 'inside' | 'above';
  percent: number; // |price - estimate| / estimate, whole percent
  marker: number;
  rangeStart: number;
  rangeEnd: number; // 0..100 positions on the visual bar
};
export type FailureKind = 'unsupported' | 'outside' | 'unavailable';

// Duplicate of price-suggestion's SUPPORTED_UNITS: kept here so this file has zero imports.
const SUPPORTED_UNITS = ['MONTH', 'ROOM_MONTH'];

/** 1234567 -> "1.234.567" (locale independent). */
export const formatVnd = (value: number) =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Where the entered price sits against the usual range. null when there is nothing to compare. */
export function pricePosition(price: number, range: Range | null): PricePosition | null {
  if (!range || !(price > 0) || !(range.estimate > 0)) return null;
  const { estimate, low, high } = range;
  const span = Math.max(high - low, 1);
  const min = Math.min(price, low - span * 0.5);
  const max = Math.max(price, high + span * 0.5);
  const at = (v: number) => Math.round(((v - min) / (max - min)) * 1000) / 10;
  return {
    position: price < low ? 'below' : price > high ? 'above' : 'inside', // edges count as inside
    percent: Math.round((Math.abs(price - estimate) / estimate) * 100),
    marker: at(price),
    rangeStart: at(low),
    rangeEnd: at(high),
  };
}

export function priceCheckMessage(p: PricePosition): string {
  if (p.position === 'inside')
    return p.percent === 0
      ? 'Giá bạn nhập nằm trong khoảng giá gợi ý, gần đúng giá gợi ý.'
      : `Giá bạn nhập nằm trong khoảng giá gợi ý (chênh khoảng ${p.percent}% so với giá gợi ý).`;
  return `Giá bạn nhập ${p.position === 'above' ? 'cao' : 'thấp'} hơn khoảng giá gợi ý, ${p.position === 'above' ? 'cao' : 'thấp'} hơn giá gợi ý khoảng ${p.percent}%.`;
}

/** Likely missing/extra zero: a price 3x off the estimate whose /10 or x10 lands in the (30% widened) range. */
export function typoSuggestion(price: number, range: Range | null): number | null {
  if (!range || !(price > 0) || !(range.estimate > 0)) return null;
  const lo = range.low * 0.7,
    hi = range.high * 1.3;
  const candidate =
    price >= range.estimate * 3 ? price / 10 : price <= range.estimate / 3 ? price * 10 : null;
  return candidate !== null && candidate >= lo && candidate <= hi ? Math.round(candidate) : null;
}

export const typoQuestion = (price: number, candidate: number) =>
  `Bạn muốn nhập ${formatVnd(candidate)} thay vì ${formatVnd(price)}?`;

const FACTOR_LABELS: Record<string, string> = {
  furnishing: 'Nâng nội thất lên Đầy đủ nội thất',
  restroom: 'Có nhà vệ sinh riêng',
  kitchen: 'Có bếp riêng',
  balcony: 'Có ban công riêng',
  window: 'Có cửa sổ',
  mezzanine: 'Có gác lửng',
  elevator: 'Có thang máy',
  air_conditioner: 'Có máy lạnh',
  swimming_pool: 'Có hồ bơi',
  garage: 'Có chỗ để ô tô (gara)',
  rooftop: 'Có sân thượng',
};

/** 400000 -> "+0,4 triệu". Tiny amounts get 2 decimals so they never read "+0 triệu". */
export function formatDeltaMillion(deltaVnd: number): string {
  const m = deltaVnd / 1e6;
  const text = (Math.round(m * 10) === 0 ? m.toFixed(2) : m.toFixed(1)).replace('.', ',');
  return `+${text.replace(/,0$/, '')} triệu`;
}

/** Known keys with a positive gain only, biggest first. */
export function explainFactors(factors: { key: string; deltaVnd: number }[] | null | undefined) {
  return (Array.isArray(factors) ? factors : [])
    .filter((f) => f && FACTOR_LABELS[f.key] && Number.isFinite(f.deltaVnd) && f.deltaVnd > 0)
    .sort((a, b) => b.deltaVnd - a.deltaVnd)
    .map((f) => ({
      key: f.key,
      label: FACTOR_LABELS[f.key],
      amount: formatDeltaMillion(f.deltaVnd),
    }));
}

/** Middle value; even counts average the two middle ones. null when empty. */
export function median(values: number[]): number | null {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}

/** "2026-11-05T..." -> "11/2026"; null when unparseable. */
export function formatMonth(iso: string | null | undefined): string | null {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

export function sourceLine(
  trainedAt: string | null | undefined,
  marginPercent: number | null | undefined
): string {
  const month = formatMonth(trainedAt);
  return [
    month && `Cập nhật tháng ${month}`,
    Number.isFinite(marginPercent) &&
      `sai số trung bình trên tập kiểm tra khoảng ${Math.round(marginPercent as number)}%`,
    'tham khảo từ dữ liệu mô phỏng',
  ]
    .filter(Boolean)
    .join(' · ');
}

// Same coordinate limits as the AI service. Ward coverage is checked on the server.
export const isInHcmc = (lat: number, lon: number) =>
  lat >= 10.35 && lat <= 11.2 && lon >= 106.35 && lon <= 107.05;

export const failureKind = (error: unknown): FailureKind =>
  (error as { response?: { status?: number } })?.response?.status === 422
    ? 'unsupported'
    : 'unavailable';

export const LOCATION_HINT = 'Nhập diện tích và chọn chi nhánh hoặc vị trí để nhận giá gợi ý.';

/** Plain-language reason shown when there is no suggestion; null while loading. */
export function noSuggestionReason(ctx: {
  unit?: string | null;
  area: number;
  hasLocation: boolean;
  failure: FailureKind | null;
}): string | null {
  if (!ctx.unit || !SUPPORTED_UNITS.includes(ctx.unit))
    return 'Giá tính theo người hiện chưa có gợi ý';
  if (!(ctx.area > 0)) return 'Nhập diện tích để xem giá gợi ý';
  if (!ctx.hasLocation) return LOCATION_HINT;
  if (ctx.failure === 'unsupported')
    return 'Chưa đủ dữ liệu để gợi ý giá cho tin này. Bạn vẫn có thể nhập giá và đăng tin.';
  if (ctx.failure === 'outside') return 'Giá gợi ý hiện chỉ hỗ trợ khu vực TP.HCM';
  if (ctx.failure === 'unavailable')
    return 'Chưa lấy được giá gợi ý lúc này. Bạn vẫn có thể nhập giá và đăng tin bình thường.';
  return null;
}

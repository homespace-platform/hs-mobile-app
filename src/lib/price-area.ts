// Asking-price summary of the listings in one area, computed in the browser from the public list API (no AI involved).
export type AreaPriceSummary = {
  count: number; // listings used (per-month prices only)
  total: number; // listings the API reports for the area
  median: number;
  low: number; // 25th percentile (nearest rank)
  high: number; // 75th percentile (nearest rank)
  min: number;
  max: number;
};

type PricedItem = { priceAmount?: number | null; priceUnit?: string | null };

// Per-person / per-m2 / per-seat prices are not comparable with a monthly rent.
const COMPARABLE_UNITS = new Set(['MONTH', 'ROOM_MONTH']);
export const MIN_LISTINGS = 3;
/** Public list API refuses size > 50, so one page is the largest sample we can take. */
export const SAMPLE_SIZE = 50;

function nearestRank(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}

export function summarizeAreaPrices(
  items: PricedItem[],
  totalElements?: number | null
): AreaPriceSummary | null {
  const prices = items
    .filter(
      (i) =>
        COMPARABLE_UNITS.has(String(i.priceUnit)) &&
        Number.isFinite(i.priceAmount) &&
        (i.priceAmount as number) > 0
    )
    .map((i) => i.priceAmount as number)
    .sort((a, b) => a - b);
  if (prices.length < MIN_LISTINGS) return null;
  const mid = prices.length >> 1;
  const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
  return {
    count: prices.length,
    total:
      Number.isFinite(totalElements) && (totalElements as number) >= prices.length
        ? (totalElements as number)
        : prices.length,
    median,
    low: nearestRank(prices, 0.25),
    high: nearestRank(prices, 0.75),
    min: prices[0],
    max: prices[prices.length - 1],
  };
}

/** 10200000 -> "10,2 triệu" */
export function formatMillion(value: number): string {
  return `${(value / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu`;
}

export const CATEGORY_API: Record<string, 'HOUSE' | 'APARTMENT' | 'ROOM'> = {
  house: 'HOUSE',
  apartment: 'APARTMENT',
  room: 'ROOM',
};

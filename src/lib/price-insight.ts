import { fetchPriceSuggestion, toPriceRequest } from '@/lib/price-suggestion';
import type {
  PriceEstimate,
  PriceEstimateRequest,
  PriceListingInput,
} from '@/lib/price-suggestion';

export type PriceDetailInput = Omit<PriceListingInput, 'amenityCodes'> & {
  id: string;
  status?: string | null;
  amenities?: { code: string }[] | null;
  address?: { latitude?: number | null; longitude?: number | null } | null;
};

export type PriceBadge = 'LOW' | 'FAIR' | 'HIGH';

export const PRICE_INSIGHT_TTL_MS = 10 * 60 * 1000;
export const PRICE_INSIGHT_TIMEOUT_MS = 8000;

/** Detail response -> AI request. null = not eligible (not PUBLISHED, no coords, area <= 0, unit not MONTH/ROOM_MONTH, category unsupported). */
export function toDetailPriceRequest(listing: PriceDetailInput): PriceEstimateRequest | null {
  if (listing.status !== 'PUBLISHED') return null;
  // Detail blocks and pricing share the create-payload shape; the detail response only differs in amenities ({code,name}[]).
  return toPriceRequest(
    { ...listing, amenityCodes: (listing.amenities ?? []).map((a) => a.code) },
    listing.address
  );
}

/** Compare monthly price with the suggested range; both edges count as "fair". */
export function classifyPrice(price: number, low: number, high: number): PriceBadge {
  if (price < low) return 'LOW';
  if (price > high) return 'HIGH';
  return 'FAIR';
}

/** "2026-11-03T..." -> "11/2026"; null for unparsable input. */
export function formatTrainedMonth(trainedAt: string): string | null {
  const d = new Date(trainedAt);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

/** Position (0-100) of the price on a bar whose middle half is the suggested range. */
export function barPosition(price: number, low: number, high: number): number {
  const span = high > low ? high - low : Math.max(high * 0.1, 1);
  const start = low - span / 2;
  return Math.min(100, Math.max(0, ((price - start) / (span * 2)) * 100));
}

/** "3,5 – 4,3 triệu/tháng" */
export function formatRange(low: number, high: number): string {
  const m = (v: number) => (v / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
  return `${m(low)} – ${m(high)} triệu/tháng`;
}

type CacheEntry = { at: number; value: Promise<PriceEstimate | null> };
const cache = new Map<string, CacheEntry>();

export function getCached(id: string, now = Date.now()): Promise<PriceEstimate | null> | undefined {
  const hit = cache.get(id);
  if (!hit) return undefined;
  if (now - hit.at >= PRICE_INSIGHT_TTL_MS) {
    cache.delete(id);
    return undefined;
  }
  return hit.value;
}

export function clearPriceInsightCache() {
  cache.clear();
}

function isValid(e: unknown): e is PriceEstimate {
  const x = e as PriceEstimate | null;
  return (
    !!x &&
    [x.low, x.high, x.marginPercent].every((n) => Number.isFinite(n)) &&
    x.low > 0 &&
    x.high >= x.low
  );
}

async function request(
  body: PriceEstimateRequest,
  timeoutMs: number
): Promise<PriceEstimate | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Race the abort too, so a fetcher that ignores the signal still cannot hang us.
    const result = await Promise.race([
      fetchPriceSuggestion(body, controller.signal),
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener('abort', () => reject(new Error('timeout')))
      ),
    ]);
    return isValid(result) ? result : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One AI call per listing id per 10 minutes (success and failure alike, no retries). Never throws.
 * Only call from the detail page client, after the page rendered.
 */
export function loadPriceInsight(
  listing: PriceDetailInput,
  timeoutMs = PRICE_INSIGHT_TIMEOUT_MS,
  now = Date.now()
): Promise<PriceEstimate | null> {
  const cached = getCached(listing.id, now);
  if (cached) return cached;
  const body = toDetailPriceRequest(listing);
  if (!body) return Promise.resolve(null);
  const value = request(body, timeoutMs);
  cache.set(listing.id, { at: now, value });
  return value;
}

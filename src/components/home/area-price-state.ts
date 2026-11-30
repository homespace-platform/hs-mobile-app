import { summarizeAreaPrices, type AreaPriceSummary } from '@/lib/price-area';

// Same states as web AreaPriceResult.
export type AreaPriceState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; summary: AreaPriceSummary }
  | { status: 'few' }
  | { status: 'error' }
  | { status: 'no-area' };

/** No city -> no-area (no request); otherwise loading. */
export const startState = (cityCode?: string | null): AreaPriceState =>
  cityCode ? { status: 'loading' } : { status: 'no-area' };

/** API outcome -> state: fewer than 3 usable listings is 'few', a failure is 'error'. */
export function outcomeState(
  page: { result?: unknown[] | null; totalElements?: number | null } | null
): AreaPriceState {
  if (!page) return { status: 'error' };
  const summary = summarizeAreaPrices((page.result ?? []) as never[], page.totalElements);
  return summary ? { status: 'ready', summary } : { status: 'few' };
}

/** Stale-answer guard: every new request or category switch bumps the id; only the latest answer may land. */
export function createRequestGuard() {
  let current = 0;
  return {
    next: () => ++current,
    invalidate: () => void ++current,
    isCurrent: (id: number) => id === current,
  };
}

import type { AnswerView, AreaDefaults } from '@/lib/price-model-area';

// Same states as web AreaPriceResult.
export type AreaPriceState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; defaults: AreaDefaults; view: AnswerView }
  | { status: 'unavailable' } // the model has no figures for this ward (or could not be reached)
  | { status: 'no-ward' } // a city is chosen but no ward yet
  | { status: 'no-area' }; // no city chosen yet

/** No city -> no-area, no ward -> no-ward (neither makes a request); otherwise loading. */
export const startState = (cityCode?: string | null, wardId?: string | null): AreaPriceState =>
  !cityCode ? { status: 'no-area' } : !wardId ? { status: 'no-ward' } : { status: 'loading' };

/** Answer -> state: null (unknown ward, failure or bad body) is 'unavailable'. */
export const outcomeState = (
  defaults: AreaDefaults | null,
  view: AnswerView | null
): AreaPriceState =>
  defaults && view ? { status: 'ready', defaults, view } : { status: 'unavailable' };

/** Stale-answer guard: every new request or category switch bumps the id; only the latest answer may land. */
export function createRequestGuard() {
  let current = 0;
  return {
    next: () => ++current,
    invalidate: () => void ++current,
    isCurrent: (id: number) => id === current,
  };
}

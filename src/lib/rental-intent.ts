// One-shot "open the rental request form" for the next listing page that opens: mobile twin of web ?action=rental-request.
// shortcut: module state instead of a navigation param threaded through every listing host; enough for one pending intent.
let pending: string | null = null;

export function requestRentalOnOpen(listingId: string) {
  pending = listingId;
}

/** True once, for the listing the intent was set for. */
export function takeRentalIntent(listingId: string) {
  if (pending !== listingId) return false;
  pending = null;
  return true;
}

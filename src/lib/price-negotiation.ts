// Mirror of hs-web-app/lib/price-negotiation.ts: keep names, numbers and wording identical.
export type PriceNegotiationStatus =
  'PENDING' | 'ACCEPTED' | 'REJECTED' | 'AUTO_REJECTED' | 'CANCELLED_BY_RENTER' | 'EXPIRED';

export interface PriceNegotiationResponse {
  id: string;
  listingId: string;
  listingTitle: string;
  ownerId: string;
  renterId: string;
  renterName?: string | null;
  proposedAmount: number;
  listingPriceAtRequest: number;
  currentListingPrice: number;
  message?: string | null;
  status: PriceNegotiationStatus;
  rejectReason?: string | null;
  respondBy?: string | null;
  respondedAt?: string | null;
  createdAt: string;
}

export const NEGOTIATION_MIN_PERCENT = 70;
export const NEGOTIATION_MESSAGE_MAX = 300;

export const NEGOTIATION_STATUS_LABELS: Record<PriceNegotiationStatus, string> = {
  PENDING: 'Đang chờ chủ nhà',
  ACCEPTED: 'Chủ nhà đã chấp nhận',
  REJECTED: 'Chủ nhà đã từ chối',
  AUTO_REJECTED: 'Tự động từ chối',
  CANCELLED_BY_RENTER: 'Bạn đã hủy',
  EXPIRED: 'Đã hết hạn',
};

export function negotiationStatusLabel(status: string): string {
  return NEGOTIATION_STATUS_LABELS[status as PriceNegotiationStatus] ?? status;
}

/** Allowed proposal range in VND: from 70% of the current price up to 1 VND below it. Null when no range exists. */
export function allowedProposalRange(currentPrice: number): { min: number; max: number } | null {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  const min = Math.ceil((currentPrice * NEGOTIATION_MIN_PERCENT) / 100);
  const max = currentPrice - 1;
  return min <= max ? { min, max } : null;
}

/** Digits-only parse of user input ('12.500.000 đ' -> 12500000). Null when empty or not a safe integer. */
export function parseVnd(text: string): number | null {
  const digits = (text ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/** 12500000 -> '12.500.000 ₫' */
export function formatVnd(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;
}

/** UX-only check (the server decides). Returns a Vietnamese message or null when acceptable. */
export function validateProposal(currentPrice: number, proposed: number | null): string | null {
  const range = allowedProposalRange(currentPrice);
  if (!range) return 'Tin này chưa có giá hợp lệ để đề xuất.';
  if (proposed === null) return 'Vui lòng nhập giá bạn muốn đề xuất.';
  if (proposed < range.min || proposed > range.max)
    return `Giá đề xuất phải từ ${formatVnd(range.min)} đến ${formatVnd(range.max)}.`;
  return null;
}

export function proposalRangeHint(currentPrice: number): string {
  const range = allowedProposalRange(currentPrice);
  if (!range) return '';
  return `Được đề xuất từ ${NEGOTIATION_MIN_PERCENT}% đến dưới 100% giá hiện tại: ${formatVnd(range.min)} – ${formatVnd(range.max)}.`;
}

/** Amount saved versus the current price, with whole percent (never negative). */
export function savingVsCurrent(
  currentPrice: number,
  proposed: number
): { amount: number; percent: number } {
  const amount = Math.max(0, currentPrice - proposed);
  return { amount, percent: currentPrice > 0 ? Math.round((amount * 100) / currentPrice) : 0 };
}

/** 'Còn 2 giờ 5 phút' / 'Còn 20 phút' / 'Đã hết hạn'. `now` is epoch ms. */
export function timeLeftText(respondBy: string | null | undefined, now: number): string {
  const end = respondBy ? Date.parse(respondBy) : NaN;
  if (Number.isNaN(end)) return '';
  const minutes = Math.ceil((end - now) / 60000);
  if (minutes <= 0) return 'Đã hết hạn';
  const days = Math.floor(minutes / 1440),
    hours = Math.floor((minutes % 1440) / 60),
    mins = minutes % 60;
  if (days > 0) return `Còn ${days} ngày${hours ? ` ${hours} giờ` : ''}`;
  if (hours > 0) return `Còn ${hours} giờ${mins ? ` ${mins} phút` : ''}`;
  return `Còn ${mins} phút`;
}

export const acceptConfirmText = (amount: number) =>
  `Cập nhật giá tin về ${formatVnd(amount)}/tháng theo đề xuất này? Các đề xuất còn lại của tin này sẽ tự động bị từ chối kèm lý do.`;

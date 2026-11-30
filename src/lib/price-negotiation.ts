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
  // Newer fields: may be absent until the Core API deploys them.
  listingSlug?: string | null;
  listingThumbnailUrl?: string | null;
  renterAvatarUrl?: string | null;
  renterVerified?: boolean;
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

export type NegotiationTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';
export type NegotiationViewer = 'OWNER' | 'RENTER';

const OWNER_STATUS_LABELS: Record<PriceNegotiationStatus, string> = {
  PENDING: 'Chờ bạn trả lời',
  ACCEPTED: 'Đã chấp nhận',
  REJECTED: 'Đã từ chối',
  AUTO_REJECTED: 'Tự động từ chối',
  CANCELLED_BY_RENTER: 'Khách đã hủy',
  EXPIRED: 'Đã hết hạn',
};
const STATUS_TONES: Record<PriceNegotiationStatus, NegotiationTone> = {
  PENDING: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  AUTO_REJECTED: 'danger',
  CANCELLED_BY_RENTER: 'neutral',
  EXPIRED: 'neutral',
};

/** Status pill text and tone. Tone names match the web `toneClasses` keys. */
export function statusPill(
  status: string,
  viewer: NegotiationViewer
): { label: string; tone: NegotiationTone } {
  const known = status as PriceNegotiationStatus;
  const label =
    viewer === 'OWNER' ? (OWNER_STATUS_LABELS[known] ?? status) : negotiationStatusLabel(status);
  return { label, tone: STATUS_TONES[known] ?? 'neutral' };
}

export type NegotiationTab = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CLOSED';
export const NEGOTIATION_TABS: { key: NegotiationTab; label: string }[] = [
  { key: 'PENDING', label: 'Đang chờ' },
  { key: 'ACCEPTED', label: 'Đã chấp nhận' },
  { key: 'REJECTED', label: 'Đã từ chối' },
  { key: 'CLOSED', label: 'Hết hạn / Đã hủy' },
];
const TAB_STATUSES: Record<NegotiationTab, PriceNegotiationStatus[]> = {
  PENDING: ['PENDING'],
  ACCEPTED: ['ACCEPTED'],
  REJECTED: ['REJECTED', 'AUTO_REJECTED'],
  CLOSED: ['EXPIRED', 'CANCELLED_BY_RENTER'],
};

/** Statuses a sub-tab lists; joined with ',' they form the `status` query parameter. */
export function statusesForTab(tab: NegotiationTab): PriceNegotiationStatus[] {
  return TAB_STATUSES[tab] ?? [];
}

/** Sub-tab that lists a status; null for an unknown status. */
export function tabForStatus(status: string): NegotiationTab | null {
  return (
    NEGOTIATION_TABS.find((t) => TAB_STATUSES[t.key].includes(status as PriceNegotiationStatus))
      ?.key ?? null
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Vietnam time (UTC+7, no DST): '23:59, 03/12/2026'. Empty for a missing or invalid date. */
export function formatDateTime(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms + 7 * 3600000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}, ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** { text: 'Hết hạn 23:59, 03/12/2026', left: 'Còn 2 ngày 23 giờ' | 'Đã hết hạn' }; empty strings when no deadline. */
export function formatDeadline(
  respondBy: string | null | undefined,
  now: number
): { text: string; left: string } {
  const at = formatDateTime(respondBy);
  return { text: at ? `Hết hạn ${at}` : '', left: at ? timeLeftText(respondBy, now) : '' };
}

/** 14800000 -> '14,8 triệu'; 13000000 -> '13 triệu'; 12350000 -> '12,35 triệu'. */
export function formatMillion(amount: number): string {
  const value = Math.round((Number.isFinite(amount) ? amount : 0) / 10000) / 100;
  return `${String(value).replace('.', ',')} triệu`;
}

/** Drop vs the current price: { amount: 1800000, percent: 12, text: '−1,8 triệu · −12%' }; text '' when not lower. */
export function priceDelta(
  currentPrice: number,
  proposed: number
): { amount: number; percent: number; text: string } {
  const { amount, percent } = savingVsCurrent(currentPrice, proposed);
  return { amount, percent, text: amount > 0 ? `−${formatMillion(amount)} · −${percent}%` : '' };
}

/** 'Giá tin 14,8 triệu → Đề xuất 13 triệu/tháng' */
export function priceComparisonText(currentPrice: number, proposed: number): string {
  return `Giá tin ${formatMillion(currentPrice)} → Đề xuất ${formatMillion(proposed)}/tháng`;
}

export const QUICK_PROPOSAL_PERCENTS = [5, 10, 15] as const;

/** Current price minus `percent`%, rounded to 100.000 VND and clamped into the allowed range. Null when no range. */
export function quickProposal(currentPrice: number, percent: number): number | null {
  const range = allowedProposalRange(currentPrice);
  if (!range) return null;
  const rounded = Math.round((currentPrice * (100 - percent)) / 100 / 100000) * 100000;
  return Math.min(range.max, Math.max(range.min, rounded));
}

/** 'Nguyễn Văn An' -> 'NA'; 'an' -> 'A'; '' -> ''. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0],
    last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export const ACCEPT_OTHERS_UNKNOWN_LINE =
  'Các đề xuất khác đang chờ cho tin này (nếu có) sẽ tự động bị từ chối kèm lý do.';

/** Lines of the landlord's accept confirmation. `otherPending` null = count unknown (loading or failed): generic line. */
export function acceptConfirmLines(
  currentPrice: number,
  proposed: number,
  otherPending: number | null
): string[] {
  const lines = [
    `Giá tin sẽ đổi từ ${formatVnd(currentPrice)} thành ${formatVnd(proposed)}/tháng.`,
  ];
  if (otherPending === null) lines.push(ACCEPT_OTHERS_UNKNOWN_LINE);
  else if (otherPending > 0)
    lines.push(
      `${otherPending} đề xuất khác đang chờ cho tin này sẽ tự động bị từ chối kèm lý do.`
    );
  return lines;
}

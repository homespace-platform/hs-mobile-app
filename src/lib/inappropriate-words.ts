// Banned words checked before "Gửi duyệt". Keep the list identical to hs-ai-service and hs-web-app.
// NFC first: iOS may send decomposed Vietnamese. Whole words only: "lồng", "cặp sách" or "chợ Đụn" do not match.
import type { ListingFormState } from '@/lib/listing-form';

const BANNED =
  /(?<![\p{L}\p{N}_])(?:địt|đụ|đéo|lồn|cặc|buồi|đĩ|vcl|vkl|đmm|đcm|clgt)(?![\p{L}\p{N}_])/iu;

export const hasInappropriateWords = (text?: string | null) =>
  !!text && BANNED.test(text.normalize('NFC'));

/** Labels of the fields that contain a banned word, in the given order, each once. */
export function findInappropriateFields(
  fields: { label: string; text?: string | null }[]
): string[] {
  const labels = fields.filter((f) => hasInappropriateWords(f.text)).map((f) => f.label);
  return [...new Set(labels)];
}

export const inappropriateMessage = (labels: string[]) =>
  `Ngôn từ không phù hợp ở: ${labels.join(', ')}. Vui lòng sửa trước khi gửi duyệt.`;

/** Owner-written text checked before "Gửi duyệt" (order of the web message), with the wizard step and anchor of each field. */
export function inappropriateFieldsOf(state: ListingFormState) {
  const { basicInfo, apartmentDetails: apt, roomDetails, furnishingAssets } = state;
  const apartment = basicInfo.category === 'apartment';
  const room = basicInfo.category === 'room';
  const field = (label: string, step: number, anchor: string, ...texts: (string | undefined)[]) =>
    texts.map((text) => ({ label, text, step, anchor }));
  return [
    field('Tiêu đề', 1, 'title', basicInfo.title),
    field('Mô tả', 5, 'description', basicInfo.description),
    field('Tên dự án', 2, 'projectName', apartment ? apt.projectName : ''),
    field('Tòa / Block', 2, 'buildingBlock', apartment ? apt.buildingBlock : ''),
    field(
      'Mã căn',
      2,
      room ? 'roomCode' : 'unitNumber',
      apartment ? apt.unitNumber : room ? roomDetails.roomCode : ''
    ),
    field('View căn hộ', 2, 'view', apartment ? apt.view : ''),
    field(
      'Tài sản bàn giao',
      2,
      'furnishingAssets',
      ...furnishingAssets.flatMap((row) => [row.assetName, row.conditionNote])
    ),
    // Catalog codes (AIR_CONDITIONER...) never match, so every entry can be checked.
    field('Tiện ích khác', 2, 'section-amenities', ...state.selectedAmenities),
    field(
      'Khoản phí khác',
      3,
      'section-monthly-expenses',
      ...state.monthlyExpenses.customFees.map((fee) => fee.name)
    ),
    field(
      'Nội quy & chính sách',
      4,
      'policies',
      ...state.listingPolicies.flatMap((row) => [row.value, row.note])
    ),
  ].flat();
}

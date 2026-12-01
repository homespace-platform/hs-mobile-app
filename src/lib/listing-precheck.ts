// AI precheck before "Gửi duyệt" (same contract as hs-web-app). The request is read from the payload
// the editor sends to core, so enum values match. AI trouble never blocks posting.
import type { ListingPayload } from '@/lib/listing-payload';
import type { ListingPolicyDefinition } from '@/lib/listing-policy';

export const PRECHECK_BUSY = 'AI đang kiểm tra tin…';
export const PRECHECK_TITLE = 'Tin chưa phù hợp để gửi duyệt';

export type PrecheckResult = { verdict?: string; reasons?: string[] };

/** Reasons to stop the submit, or null to continue. Only MANUAL blocks; AI trouble (null) never blocks posting. */
export function precheckBlock(result?: PrecheckResult | null): string[] | null {
  if (result?.verdict !== 'MANUAL') return null;
  const reasons = (result.reasons ?? []).filter((reason) => reason?.trim());
  return reasons.length ? reasons : ['Tin cần được điều chỉnh trước khi gửi duyệt.'];
}

export const precheckMessage = (reasons: string[]) =>
  [...reasons.map((reason) => `• ${reason}`), 'Vui lòng sửa các điểm trên rồi gửi lại.'].join('\n');

/**
 * "Gửi duyệt" gate before the AI: validation errors stay inline under the fields; the language
 * line goes to the PRECHECK_TITLE dialog. The AI runs only when both are clean.
 */
export function submitGate(validationOk: boolean, languageLabels: string[]) {
  const reasons = languageLabels.length
    ? [`Ngôn từ không phù hợp ở: ${languageLabels.join(', ')}.`]
    : [];
  return { reasons, runAi: validationOk && !reasons.length };
}

const POLICY_NOTES = {
  pets: 'petPolicy',
  smoking: 'smokingPolicy',
  sublet: 'subleasePolicy',
  overnight: 'overnightGuestPolicy',
  buildingRules: 'buildingRulesPolicy',
  commonAreas: 'sharedAmenitiesPolicy',
};

export function buildPrecheckRequest(
  payload: ListingPayload,
  extra: {
    wardId?: string | null;
    imageCount: number;
    policyDefinitions: ListingPolicyDefinition[];
  }
) {
  const apt = payload.apartmentDetail;
  const house = payload.houseDetail;
  const room = payload.roomDetail;
  const charge = (type: string) => {
    const found = payload.charges.find((c) => c.chargeType === type);
    return found ? { mode: found.billingMethod, rate: found.amount ?? null } : null;
  };
  // A TEXT policy keeps its text in value; the others keep it in note.
  const policy = (code: string) => {
    const row = payload.policies.find((p) => p.code === code);
    const isText = extra.policyDefinitions.some((d) => d.code === code && d.valueType === 'TEXT');
    return (isText ? row?.value : row?.note)?.trim() || null;
  };
  return {
    category: payload.category,
    wardId: extra.wardId || null,
    imageCount: extra.imageCount,
    title: payload.title,
    description: payload.description,
    projectName: apt?.projectName || null,
    block: apt?.buildingBlock ?? null,
    unitCode: apt?.unitCode ?? room?.roomCode ?? null,
    view: apt?.viewDescription ?? null,
    area: payload.areaM2,
    floor: apt?.floorNumber ?? room?.floorNumber ?? null,
    totalFloors: apt?.buildingTotalFloors ?? house?.totalFloors ?? null,
    bedrooms: apt?.bedroomCount ?? house?.bedroomCount ?? null,
    bathrooms: apt?.bathroomCount ?? house?.bathroomCount ?? null,
    livingRooms: apt?.livingRoomCount ?? house?.livingRoomCount ?? null,
    kitchens: apt?.kitchenCount ?? house?.kitchenCount ?? null,
    maxOccupants: apt?.maxOccupants ?? house?.maxOccupants ?? room?.maxOccupants ?? null,
    furnishing: (apt ?? house ?? room)?.furnishingStatus ?? null,
    assets: payload.furnishings.map((row) => ({
      name: row.assetName,
      note: row.conditionNote ?? null,
    })),
    customAmenities: payload.customAmenities,
    price: payload.pricing.amount,
    priceUnit: payload.pricing.unit,
    depositMonths: payload.pricing.depositMonths ?? null,
    minLeaseMonths: payload.pricing.minimumLeaseMonths,
    electricity: charge('ELECTRICITY'),
    water: charge('WATER'),
    customFees: payload.charges
      .filter((c) => c.chargeType === 'OTHER')
      .map((c) => ({ name: c.customName ?? '', amount: c.amount ?? null })),
    policyNotes: Object.fromEntries(
      Object.entries(POLICY_NOTES).map(([key, code]) => [key, policy(code)])
    ),
  };
}

export type PrecheckRequest = ReturnType<typeof buildPrecheckRequest>;

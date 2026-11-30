import axiosClient from '@/lib/axios-client';
import type { ApiResponse } from '@/types/api';

export type PriceEstimateRequest = Record<string, string | number | boolean | string[]>;
export type PriceEstimate = {
  estimate: number;
  low: number;
  high: number;
  pricePerM2: number;
  marginPercent: number;
  trainedAt: string;
};
// Minimal structural shapes (mobile ListingPayload / ListingDetail both satisfy them; web names are identical).
type DetailBlock = Record<string, string | number | boolean | null | undefined>;
export type PriceListingInput = {
  category?: string | null;
  areaM2: number;
  pricing: { unit?: string | null };
  amenityCodes?: string[] | null;
  apartmentDetail?: DetailBlock | null;
  houseDetail?: DetailBlock | null;
  roomDetail?: DetailBlock | null;
};
type Coordinates = { latitude?: number | null; longitude?: number | null } | null | undefined;

// The model was trained per month and per room/house/apartment; per-person or per-m² prices are not comparable.
const SUPPORTED_UNITS = new Set(['MONTH', 'ROOM_MONTH']);

/** Create-listing payload (what will be published) -> AI price request. null when something the model needs is missing. */
export function toPriceRequest(
  payload: PriceListingInput,
  address: Coordinates
): PriceEstimateRequest | null {
  const { apartmentDetail: apartment, houseDetail: house, roomDetail: room } = payload;
  const detail = apartment ?? house ?? room;
  if (!detail || !SUPPORTED_UNITS.has(String(payload.pricing.unit))) return null;
  if (typeof address?.latitude !== 'number' || typeof address.longitude !== 'number') return null;
  if (!(payload.areaM2 > 0)) return null;
  const request: Record<string, unknown> = {
    category: payload.category,
    area_m2: payload.areaM2,
    lat: address.latitude,
    lon: address.longitude,
    furnishing_status: detail.furnishingStatus,
    amenities: payload.amenityCodes ?? [],
    // A room has no bedroom/bathroom fields; the model was trained with 1 and 1 for rooms.
    bedroom_count: room ? 1 : (apartment ?? house)?.bedroomCount,
    bathroom_count: room ? 1 : (apartment ?? house)?.bathroomCount,
    max_occupants: detail.maxOccupants,
    ...(apartment && {
      floor_number: apartment.floorNumber,
      building_total_floors: apartment.buildingTotalFloors,
    }),
    ...(house && {
      land_area_m2: house.landAreaM2,
      total_floors: house.totalFloors,
      frontage_width_m: house.frontageWidthM,
      has_garage: house.hasGarage,
      has_rooftop: house.hasRooftop,
    }),
    ...(room && {
      floor_number: room.floorNumber,
      restroom_type: room.restroomType,
      kitchen_type: room.kitchenType,
      balcony_type: room.balconyType,
      has_window: room.hasWindow,
      has_mezzanine: room.hasMezzanine,
      parking_policy: room.parkingPolicy,
    }),
  };
  // The AI service rejects explicit nulls on typed fields; leaving a field out means "not applicable".
  return Object.fromEntries(
    Object.entries(request).filter(([, v]) => v !== null && v !== undefined)
  ) as PriceEstimateRequest;
}

export async function fetchPriceSuggestion(
  body: PriceEstimateRequest,
  signal: AbortSignal
): Promise<PriceEstimate> {
  const response = await axiosClient.post<ApiResponse<PriceEstimate>>(
    '/api/v1/ai/price/estimate',
    body,
    { signal, timeout: 8000 }
  );
  return response.data.result;
}

export type PriceExplain = PriceEstimate & { factors: { key: string; deltaVnd: number }[] };

/** Same body as the estimate; the response adds what would raise the suggested price. Callers must swallow rejections. */
export async function fetchPriceExplain(
  body: PriceEstimateRequest,
  signal: AbortSignal
): Promise<PriceExplain> {
  const response = await axiosClient.post<ApiResponse<PriceExplain>>(
    '/api/v1/ai/price/explain',
    body,
    { signal, timeout: 8000 }
  );
  return response.data.result;
}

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
type Coordinates =
  | { wardId?: string | null; latitude?: number | null; longitude?: number | null }
  | null
  | undefined;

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
  if (!address.wardId || !payload.category || typeof detail.furnishingStatus !== 'string')
    return null;
  return {
    category: payload.category,
    ward_id: String(address.wardId),
    price_unit: String(payload.pricing.unit),
    area_m2: payload.areaM2,
    lat: address.latitude,
    lon: address.longitude,
    furnishing_status: detail.furnishingStatus,
  };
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

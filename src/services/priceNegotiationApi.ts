import axiosClient from '@/lib/axios-client';
import type { PriceNegotiationResponse as PriceNegotiation } from '@/lib/price-negotiation';
import type { ApiResponse, PageResponse } from '@/types/api';

const BASE = '/api/v1/price-negotiations';
const result = async <T>(request: Promise<{ data: ApiResponse<T> }>) => (await request).data.result;

export const createNegotiation = (body: {
  listingId: string;
  proposedAmount: number;
  message?: string;
}) => result(axiosClient.post<ApiResponse<PriceNegotiation>>(BASE, body));

/** `status` is comma-separated (e.g. 'REJECTED,AUTO_REJECTED'); omitted = all statuses. */
export const listMyNegotiations = (page = 1, status?: string) =>
  axiosClient
    .get<PageResponse<PriceNegotiation>>(`${BASE}/my`, {
      params: { page, size: 10, status: status || undefined },
    })
    .then((response) => response.data);

export const listOwnerNegotiations = (page = 1, status?: string) =>
  axiosClient
    .get<PageResponse<PriceNegotiation>>(`${BASE}/owner`, {
      params: { page, size: 10, status: status || undefined },
    })
    .then((response) => response.data);

/** Pending proposals of one of the owner's listings (count only). */
export const countOwnerPendingForListing = (listingId: string) =>
  axiosClient
    .get<PageResponse<PriceNegotiation>>(`${BASE}/owner`, {
      params: { listingId, status: 'PENDING', size: 1 },
    })
    .then((response) => response.data.totalElements ?? 0);

/** One proposal; only its landlord or renter may read it (404 otherwise). */
export const getNegotiation = (id: string) =>
  result(axiosClient.get<ApiResponse<PriceNegotiation>>(`${BASE}/${encodeURIComponent(id)}`));

/** The signed-in renter's latest proposal on a listing, or null. */
export const getMyNegotiationForListing = (listingId: string) =>
  result(
    axiosClient.get<ApiResponse<PriceNegotiation | null>>(`${BASE}/by-listing/${listingId}/mine`)
  )
    .then((row) => row ?? null)
    .catch(() => null);

export const cancelNegotiation = (id: string) =>
  result(axiosClient.put<ApiResponse<PriceNegotiation>>(`${BASE}/${id}/cancel`));
export const acceptNegotiation = (id: string) =>
  result(axiosClient.put<ApiResponse<PriceNegotiation>>(`${BASE}/${id}/accept`));
export const rejectNegotiation = (id: string, reason?: string) =>
  result(axiosClient.put<ApiResponse<PriceNegotiation>>(`${BASE}/${id}/reject`, { reason }));

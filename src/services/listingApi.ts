import axiosClient from '@/lib/axios-client';
import type { ApiResponse, PageResponse, VietmapAddress } from '@/types/api';

export async function reportListing(listingId: string, reason: string) {
  await axiosClient.post(`/api/v1/listings/${encodeURIComponent(listingId)}/reports`, { reason });
}

export const MOCK_LISTING_IMAGE =
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267d?auto=format&fit=crop&w=1200&q=80';

export function listingImage(url?: string | null) {
  return !url || url.includes('homespace-dev-files') ? MOCK_LISTING_IMAGE : url;
}

export type ListingSummary = {
  id: string;
  title: string;
  category: string;
  subtype: string;
  areaM2: number;
  priceAmount: number;
  priceUnit?: string;
  negotiable?: boolean;
  coverImageUrl?: string | null;
  imageUrls?: string[];
  fullAddress?: string | null;
  provinceName?: string | null;
  bedroomCount?: number | null;
  bathroomCount?: number | null;
  furnishingStatus?: string | null;
  ownerName?: string | null;
  publishedAt?: string | null;
  availableFrom?: string | null;
  viewCount?: number;
  // Also returned by /public/listings (see web PublicListingSummaryResponse).
  ownerAvatarUrl?: string | null;
  hasVideo?: boolean;
  updatedAt?: string | null;
};

type DetailValues = Record<string, string | number | boolean | null | undefined>;

export type ListingDetail = {
  id: string;
  ownerId: string;
  branchId?: string | null;
  title: string;
  description: string;
  category: string;
  subtype: string;
  rentalMode: string;
  status: string;
  /** Set while a change to this listing waits for admin review. */
  pendingEditId?: string | null;
  operationalStatus?: string;
  /** Owner only: why the last edit was refused. */
  editRejectionReason?: string | null;
  availableFrom: string;
  areaM2: number;
  maxMotorbikeCount?: number | null;
  maxCarCount?: number | null;
  pricing: {
    amount: number;
    currency: string;
    unit: string;
    negotiable: boolean;
    depositType: string;
    depositAmount?: number | null;
    depositMonths?: number | null;
    paymentCycle: string;
    minimumLeaseMonths: number;
    managementFeeIncluded: boolean;
    vatIncluded?: boolean | null;
  };
  apartmentDetail?: DetailValues | null;
  houseDetail?: DetailValues | null;
  officeDetail?: DetailValues | null;
  commercialDetail?: DetailValues | null;
  roomDetail?: DetailValues | null;
  amenities: { code: string; name: string }[];
  customAmenities: string[];
  furnishings?: {
    itemCode?: string | null;
    assetName: string;
    quantity: number;
    handoverCondition: string;
    handoverConditionLabel?: string;
    conditionNote?: string | null;
  }[];
  policies?: {
    code: string;
    label?: string;
    value: string;
    displayValue?: string;
    note?: string | null;
  }[];
  charges: {
    chargeType: string;
    billingMethod: string;
    amount?: number | null;
    unit?: string | null;
    includedInRent: boolean;
    customName?: string | null;
    description?: string | null;
    currency?: string | null;
    sortOrder?: number;
  }[];
  address?: (VietmapAddress & { id?: string; listingId?: string }) | null;
  owner?: {
    id: string;
    displayName: string;
    phone?: string | null;
    avatarUrl?: string | null;
  } | null;
  media: {
    id: string;
    storageObjectId?: string | null;
    mediaType: string;
    sortOrder: number;
    cover: boolean;
    url?: string | null;
    contentType?: string | null;
    sizeBytes?: number;
  }[];
  viewingDays?: string[];
  viewingSlots?: string[];
  publishedAt?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
  viewCount?: number;
};

export async function getPublicListings(params: Record<string, string | number | boolean>) {
  return (await getPublicListingsPage(params)).result ?? [];
}

export async function getPublicListingsPage(params: Record<string, string | number | boolean>) {
  if (!params.cityId) throw new Error('Vui lòng chọn tỉnh/thành trước khi tìm nhà.');
  return (
    await axiosClient.get<PageResponse<ListingSummary>>('/api/v1/public/listings', { params })
  ).data;
}

/** Published listing count of the 5 home metros, optionally per category. */
export async function getCityListingCounts(category?: string) {
  return (
    (
      await axiosClient.get<ApiResponse<{ cityId: string; count: number }[]>>(
        '/api/v1/public/listings/city-counts',
        { params: category ? { category } : undefined }
      )
    ).data.result ?? []
  );
}

export async function getAccessibleListing(id: string) {
  return (
    await axiosClient.get<ApiResponse<ListingDetail>>(`/api/v1/listings/${encodeURIComponent(id)}`)
  ).data.result;
}

/** Web listingService.getById: the public detail, as an AI listing card reads it. */
export async function getPublicListing(id: string) {
  return (
    await axiosClient.get<
      ApiResponse<ListingDetail & { active?: boolean; expiresAt?: string | null }>
    >(`/api/v1/public/listings/${encodeURIComponent(id)}`)
  ).data.result;
}

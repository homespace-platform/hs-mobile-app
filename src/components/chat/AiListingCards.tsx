// Mobile counterpart of hs-web-app/components/chat/AiListingCards.tsx, AiListingCompactCard.tsx and
// AiListingLinks.tsx. A tap opens the in-app listing detail instead of a new browser tab.
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { isAxiosError } from 'axios';
import Icon from '@/components/Icon';
import { cardListingIds, createListingCardLoader } from '@/lib/ai-listing-cards';
import { getPublicListing, listingImage } from '@/services/listingApi';

type Listing = Awaited<ReturnType<typeof getPublicListing>>;
type OpenListing = (id: string) => void;

const loadListing = createListingCardLoader(async (id: string) => {
  const listing = await getPublicListing(id);
  if (
    listing.id.toLowerCase() !== id ||
    listing.status !== 'PUBLISHED' ||
    !listing.active ||
    (listing.expiresAt && new Date(listing.expiresAt).getTime() <= Date.now())
  ) {
    throw new Error('Listing unavailable');
  }
  return listing;
});

const CATEGORY_LABELS: Record<string, string> = {
  ROOM: 'Phòng trọ',
  HOUSE: 'Nhà nguyên căn',
  APARTMENT: 'Chung cư',
  OFFICE: 'Văn phòng',
  COMMERCIAL_SPACE: 'Mặt bằng',
};
const PRICE_UNITS: Record<string, string> = {
  MONTH: 'tháng',
  ROOM_MONTH: 'phòng/tháng',
  PERSON_MONTH: 'người/tháng',
  M2_MONTH: 'm²/tháng',
  SEAT_MONTH: 'chỗ/tháng',
};

function formatPrice(listing: Listing): string {
  const pricing = listing.pricing;
  if (pricing?.amount == null || !Number.isFinite(Number(pricing.amount)))
    return 'Chưa rõ giá thuê';
  const currency = pricing.currency === 'VND' ? 'đ' : pricing.currency || '';
  const unit = PRICE_UNITS[pricing.unit] || 'chưa rõ đơn vị';
  return `${Number(pricing.amount).toLocaleString('vi-VN')} ${currency}/${unit}`;
}

export function AiListingCompactCard({
  listing,
  position,
  onOpen,
}: {
  listing: Listing;
  position: number;
  onOpen: OpenListing;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const cover = [...(listing.media || [])]
    .filter(
      (item) => item.mediaType === 'IMAGE' && item.url && /^(https?:\/\/|\/(?!\/))/.test(item.url)
    )
    .sort(
      (a, b) =>
        Number(Boolean(b.cover)) - Number(Boolean(a.cover)) ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    )[0];
  const coverUrl = cover?.url;
  const detail =
    listing.category === 'ROOM'
      ? listing.roomDetail
      : listing.category === 'HOUSE'
        ? listing.houseDetail
        : listing.apartmentDetail;
  const occupants = Number(detail?.maxOccupants ?? NaN);
  const bedroomValue =
    listing.category === 'HOUSE'
      ? listing.houseDetail?.bedroomCount
      : listing.category === 'APARTMENT'
        ? listing.apartmentDetail?.bedroomCount
        : undefined;
  const bedrooms = bedroomValue == null ? null : Number(bedroomValue);
  const facts: string[] = [];
  if (
    listing.areaM2 != null &&
    Number.isFinite(Number(listing.areaM2)) &&
    Number(listing.areaM2) > 0
  )
    facts.push(`${Number(listing.areaM2).toLocaleString('vi-VN')} m²`);
  if (bedrooms != null && bedrooms > 0) facts.push(`${bedrooms} phòng ngủ`);
  else if (listing.category === 'APARTMENT' && bedrooms === 0) facts.push('Không phòng ngủ riêng');
  if (occupants > 0) facts.push(`Tối đa ${occupants} người`);
  const location = [listing.address?.ward, listing.address?.city].filter(Boolean).join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${listing.title} — Mở chi tiết`}
      onPress={() => onOpen(listing.id)}
      className="flex-row gap-2 rounded-lg border border-border bg-background p-1.5 active:bg-primary-soft">
      <View className="h-16 w-16 self-center overflow-hidden rounded-md bg-muted">
        {coverUrl && failedImage !== coverUrl ? (
          <Image
            source={{ uri: listingImage(coverUrl) }}
            resizeMode="cover"
            onError={() => setFailedImage(coverUrl)}
            className="h-full w-full"
          />
        ) : (
          <View
            accessible
            accessibilityLabel="Chưa có ảnh bìa"
            className="flex-1 items-center justify-center gap-0.5">
            <Icon name="image-outline" size={16} className="text-muted-foreground" />
            <Text className="text-[9px] text-muted-foreground">Chưa có ảnh</Text>
          </View>
        )}
        <Text
          accessibilityLabel={`Tin ${position}`}
          className="absolute left-0.5 top-0.5 min-w-4 rounded bg-background px-0.5 text-center text-[10px] font-bold text-primary">
          {position}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-start gap-1">
          <Text numberOfLines={1} className="flex-1 text-xs font-semibold text-foreground">
            {listing.title}
          </Text>
          <Icon name="arrow-forward-outline" size={14} className="text-muted-foreground" />
        </View>
        <Text className="text-xs font-bold text-primary">{formatPrice(listing)}</Text>
        <View className="mt-0.5 flex-row flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Text className="rounded bg-muted px-1 text-[10px] font-medium text-foreground">
            {CATEGORY_LABELS[listing.category] || 'Tin cho thuê'}
          </Text>
          {facts.map((fact) => (
            <Text key={fact} className="text-[10px] text-muted-foreground">
              {fact}
            </Text>
          ))}
        </View>
        {location ? (
          <View className="mt-0.5 flex-row items-center gap-0.5">
            <Icon name="location-outline" size={10} className="text-muted-foreground" />
            <Text numberOfLines={1} className="flex-1 text-[10px] text-muted-foreground">
              {location}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function ListingCard({
  id,
  position,
  onOpen,
}: {
  id: string;
  position: number;
  onOpen: OpenListing;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ listing?: Listing; error?: 'unavailable' | 'network' }>({});

  useEffect(() => {
    let cancelled = false;
    setState({});
    loadListing(id)
      .then((listing) => {
        if (!cancelled) setState({ listing });
      })
      .catch((error) => {
        if (cancelled) return;
        const unavailable =
          !isAxiosError(error) || [403, 404, 410].includes(error.response?.status || 0);
        setState({ error: unavailable ? 'unavailable' : 'network' });
      });
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  if (state.listing)
    return <AiListingCompactCard listing={state.listing} position={position} onOpen={onOpen} />;
  if (state.error)
    return (
      <View accessibilityLiveRegion="polite" className="rounded-2xl border border-border p-4">
        <Text className="mb-1 text-xs font-semibold text-muted-foreground">Tin {position}</Text>
        <Text className="text-xs text-muted-foreground">
          {state.error === 'unavailable'
            ? 'Tin này hiện không còn hiển thị công khai.'
            : 'Chưa tải được tin đăng. Nội dung tư vấn vẫn được giữ nguyên.'}
        </Text>
        {state.error === 'network' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAttempt((value) => value + 1)}
            className="mt-2 min-h-11 justify-center self-start">
            <Text className="text-xs text-primary underline">Thử lại</Text>
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <View
      accessibilityLabel={`Đang tải tin ${position}`}
      className="min-h-[72px] flex-row gap-2 rounded-lg border border-border bg-muted p-1.5">
      <View className="h-16 w-16 rounded-md bg-background" />
      <View className="flex-1">
        <View className="h-3 w-3/4 rounded bg-background" />
        <View className="mt-2 h-3 w-1/3 rounded bg-background" />
        <Text className="mt-3 text-xs text-muted-foreground">Đang tải tin {position}…</Text>
      </View>
    </View>
  );
}

export default function AiListingCards({
  listingIds,
  positions,
  onOpenListing,
}: {
  listingIds: string[];
  positions?: Record<string, number>;
  onOpenListing: OpenListing;
}) {
  const ids = cardListingIds(listingIds);
  if (!ids.length) return null;
  return (
    <View className="mt-2" accessibilityLabel="Tin đăng được đề xuất">
      <Text className="mb-1 text-[10px] text-muted-foreground">Bấm thẻ để mở chi tiết.</Text>
      <View className="gap-1.5">
        {ids.map((id, index) => (
          <ListingCard
            key={id}
            id={id}
            position={positions?.[id] || index + 1}
            onOpen={onOpenListing}
          />
        ))}
      </View>
    </View>
  );
}

/** Reused results: a compact link per listing, opening the detail like a card. */
export function AiListingLinks({
  listingIds,
  positions,
  onOpenListing,
}: {
  listingIds: string[];
  positions?: Record<string, number>;
  onOpenListing: OpenListing;
}) {
  if (!listingIds.length) return null;
  return (
    <View
      accessibilityLabel="Tin đã hiển thị trước đó"
      className="mt-2 flex-row flex-wrap items-center gap-1.5">
      <Text className="text-[11px] text-muted-foreground">Tin đã xem ở trên:</Text>
      {listingIds.map((id, index) => (
        <Pressable
          key={id}
          accessibilityRole="link"
          onPress={() => onOpenListing(id)}
          className="min-h-8 flex-row items-center gap-0.5 rounded-md border border-border bg-background px-1.5 py-0.5">
          <Text className="text-[11px] font-medium text-primary">
            Tin {positions?.[id] || index + 1}
          </Text>
          <Icon name="arrow-forward-outline" size={12} className="text-primary" />
        </Pressable>
      ))}
    </View>
  );
}

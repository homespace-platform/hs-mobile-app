// Port of hs-web-app SimilarListings.tsx. Public-listings lookup, started only by the button tap.
// Hidden when city/ward/category/area are unknown.
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { formatVnd, median } from '@/lib/price-assist';
import type ListingDetailScreenType from '@/screens/ListingDetailScreen';
import { getPublicListingsPage, type ListingSummary } from '@/services/listingApi';

type Found = { key: string; items: ListingSummary[] | 'error' };

// Loaded on demand (when a similar listing is tapped): a static import would create the cycle
// editor -> detail screen -> draft screen -> editor, which can leave a component undefined while Metro evaluates modules.
function loadDetailScreen(): typeof ListingDetailScreenType {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/screens/ListingDetailScreen').default;
}

export default function SimilarListings({
  cityId,
  wardId,
  category,
  area,
}: {
  cityId?: string | null;
  wardId?: string | null;
  category: string;
  area: number;
}) {
  const [found, setFound] = useState<Found | null>(null);
  const [loading, setLoading] = useState(false);
  /** The opened listing: shown over the editor, which keeps the unsaved form. */
  const [shown, setShown] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (!cityId || !wardId || !category || !(area > 0)) return null;

  const key = [cityId, wardId, category, Math.round(area)].join('|');
  const load = async () => {
    setLoading(true);
    try {
      const page = await getPublicListingsPage({
        cityId,
        wardId,
        category,
        areaMin: Math.round(area * 0.8),
        areaMax: Math.round(area * 1.2),
        size: 20,
        sort: 'newest',
      });
      if (alive.current) setFound({ key, items: page.result ?? [] });
    } catch {
      if (alive.current) setFound({ key, items: 'error' });
    } finally {
      if (alive.current) setLoading(false);
    }
  };

  const items = found?.key === key ? found.items : null; // inputs changed -> old result is stale
  // Only monthly prices are comparable with the price field.
  const monthly = Array.isArray(items)
    ? items.filter((l) => l.priceUnit === 'MONTH' || l.priceUnit === 'ROOM_MONTH')
    : [];
  const mid = median(monthly.map((l) => l.priceAmount));
  const close = () => setShown(null);
  const DetailScreen = shown ? loadDetailScreen() : null;
  return (
    <View className="mt-2">
      {items === null || items === 'error' ? (
        <Pressable
          onPress={load}
          disabled={loading}
          accessibilityRole="button"
          accessibilityState={{ disabled: loading, busy: loading }}
          accessibilityLabel="Xem tin tương tự"
          className={`min-h-11 justify-center self-start active:opacity-70 ${loading ? 'opacity-60' : ''}`}>
          <Text className="text-sm font-semibold text-primary">
            {loading ? 'Đang tìm...' : 'Xem tin tương tự'}
          </Text>
        </Pressable>
      ) : null}
      <View accessibilityLiveRegion="polite">
        {items === 'error' ? (
          <Text className="text-xs text-muted-foreground">
            Chưa tải được tin cùng khu vực lúc này.
          </Text>
        ) : null}
        {Array.isArray(items) ? (
          <View className="rounded-xl border border-border bg-muted px-3 py-2.5">
            <Text className="text-sm font-semibold text-foreground">
              Tin cùng khu vực đang đăng
            </Text>
            {items.length === 0 ? (
              <Text className="text-xs text-muted-foreground">
                Chưa có tin cùng khu vực và diện tích gần giống.
              </Text>
            ) : (
              <>
                {mid !== null ? (
                  <Text className="text-xs text-muted-foreground">
                    Mức giá ở giữa của {monthly.length} tin (một nửa rẻ hơn, một nửa đắt hơn):{' '}
                    {formatVnd(mid)} ₫ / tháng. Dựa trên {items.length} tin gần nhất cùng khu vực.
                  </Text>
                ) : null}
                <View className="mt-1.5">
                  {items.slice(0, 5).map((l) => (
                    <Pressable
                      key={l.id}
                      onPress={() => setShown(l.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Mở tin: ${l.title}`}
                      className="min-h-11 justify-center active:opacity-70">
                      <Text numberOfLines={1} className="text-sm text-foreground">
                        {l.title}
                      </Text>
                      <Text className="text-xs text-muted-foreground">
                        {formatVnd(l.priceAmount)} ₫ / tháng · {l.areaM2} m²
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </View>
        ) : null}
      </View>
      {shown && DetailScreen ? (
        <Modal animationType="slide" onRequestClose={close}>
          <DetailScreen
            key={shown}
            listingId={shown}
            onBack={close}
            onOpenListing={setShown}
            // Reading only: the editor keeps its unsaved form underneath.
            onOpenMessages={close}
            onOpenManagement={close}
            onSelectTab={close}
          />
        </Modal>
      ) : null}
    </View>
  );
}

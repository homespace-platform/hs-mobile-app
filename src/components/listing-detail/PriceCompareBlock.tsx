import { useEffect, useState } from 'react';
import { InteractionManager, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import {
  barPosition,
  classifyPrice,
  formatRange,
  formatTrainedMonth,
  loadPriceInsight,
  type PriceBadge,
} from '@/lib/price-insight';
import type { PriceEstimate } from '@/lib/price-suggestion';
import type { ListingDetail } from '@/services/listingApi';

// Same labels as web PriceCompareBlock; tokens: below = informational, fair = positive, above = caution.
export const BADGES: Record<PriceBadge, { label: string; box: string; text: string }> = {
  LOW: { label: 'Thấp hơn mức gợi ý', box: 'bg-primary-soft', text: 'text-primary' },
  FAIR: { label: 'Phù hợp với mức gợi ý', box: 'bg-success-soft', text: 'text-success' },
  HIGH: { label: 'Cao hơn mức gợi ý', box: 'bg-warning-soft', text: 'text-warning' },
};
export const HELP =
  'Mức gợi ý được tính từ các tin có diện tích, vị trí, nội thất tương tự trên HomeSpace.';

/** Renders nothing while loading, when ineligible, or on any failure. Mount only for signed-in viewers. */
export default function PriceCompareBlock({ listing }: { listing: ListingDetail }) {
  const [estimate, setEstimate] = useState<PriceEstimate | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Defer past interactions so the screen never waits on the AI service.
    const task = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        // The cast bridges the mobile detail type to the web response type the shared lib is typed with.
        void loadPriceInsight(listing)
          .then((e) => {
            if (!cancelled) setEstimate(e);
          })
          .catch(() => undefined);
      }, 500);
    });
    return () => {
      cancelled = true;
      task.cancel();
      if (timer) clearTimeout(timer);
    };
    // Keyed by listing id: a refreshed detail object must not trigger another call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listing.id]);

  if (!estimate) return null;
  const price = listing.pricing.amount;
  const badge = BADGES[classifyPrice(price, estimate.low, estimate.high)];
  const month = formatTrainedMonth(estimate.trainedAt);
  const pos = barPosition(price, estimate.low, estimate.high);
  const range = formatRange(estimate.low, estimate.high);

  return (
    <View className="mt-4 gap-3 rounded-xl border border-border bg-muted p-4">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text accessibilityRole="header" className="text-sm font-bold text-foreground">
          So với giá gợi ý
        </Text>
        <View className={`rounded-full px-2.5 py-1 ${badge.box}`}>
          <Text className={`text-xs font-semibold ${badge.text}`}>{badge.label}</Text>
        </View>
      </View>

      {/* Middle half of the bar = suggested range; the marker is the listing price. */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${badge.label}. Khoảng gợi ý ${range}.`}
        className="h-2 rounded-full bg-border">
        <View
          className="absolute inset-y-0 rounded-full bg-primary-border"
          style={{ left: '25%', width: '50%' }}
        />
        <View
          className="absolute h-4 w-1.5 rounded-full bg-primary"
          style={{ left: `${pos}%`, top: -4, marginLeft: -3 }}
        />
      </View>

      <Text className="text-sm text-foreground">
        Giá gợi ý cho tin có diện tích, vị trí và nội thất tương tự:{' '}
        <Text className="font-bold">{range}</Text>
      </Text>
      <View className="gap-1">
        <Text className="text-xs text-muted-foreground">
          Giá thực tế có thể chênh khoảng {Math.round(estimate.marginPercent)}% so với gợi ý
        </Text>
        {month ? (
          <Text className="text-xs text-muted-foreground">Cập nhật tháng {month}</Text>
        ) : null}
        <Text className="text-xs text-muted-foreground">
          Đây là giá rao để tham khảo, có thể thương lượng với chủ nhà.
        </Text>
        <View className="flex-row items-start gap-1.5">
          <Icon
            name="information-circle-outline"
            size={14}
            className="mt-0.5 text-muted-foreground"
          />
          <Text className="flex-1 text-xs text-muted-foreground">{HELP}</Text>
        </View>
      </View>
    </View>
  );
}

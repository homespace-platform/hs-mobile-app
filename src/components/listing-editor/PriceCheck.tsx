// Port of hs-web-app PriceCheck.tsx: typed price against the usual range, plus the typo guard.
import { Pressable, Text, View } from 'react-native';

import {
  priceCheckMessage,
  pricePosition,
  typoQuestion,
  typoSuggestion,
  type Range,
} from '@/lib/price-assist';

export default function PriceCheck({
  price,
  range,
  onApply,
}: {
  price: number;
  range: Range;
  onApply: (price: number) => void;
}) {
  const p = pricePosition(price, range);
  if (!p) return null;
  const typo = typoSuggestion(price, range);
  return (
    <View accessibilityLiveRegion="polite" className="mt-2">
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        className="h-2 rounded-full bg-muted">
        <View
          className="absolute inset-y-0 rounded-full bg-primary-soft"
          style={{ left: `${p.rangeStart}%`, width: `${p.rangeEnd - p.rangeStart}%` }}
        />
        <View
          className="absolute -top-[3px] h-3.5 w-3.5 rounded-full border-2 border-background bg-primary"
          style={{ left: `${p.marker}%`, marginLeft: -7 }}
        />
      </View>
      <Text className="mt-1.5 text-sm text-foreground">{priceCheckMessage(p)}</Text>
      {typo !== null ? (
        <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
          <Text className="text-sm text-foreground">{typoQuestion(price, typo)}</Text>
          <Pressable
            onPress={() => onApply(typo)}
            accessibilityRole="button"
            accessibilityLabel="Đổi giá"
            className="min-h-11 justify-center rounded-xl border border-primary px-4 active:opacity-70">
            <Text className="text-sm font-semibold text-primary">Đổi giá</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

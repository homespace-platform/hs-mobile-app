// Port of hs-web-app PriceSuggestion.tsx. Optional assist under the price field: any failure only
// changes a neutral note, the landlord can always type the price and publish.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import {
  failureKind,
  formatVnd,
  isInHcmc,
  noSuggestionReason,
  sourceLine,
  type FailureKind,
} from '@/lib/price-assist';
import {
  fetchPriceSuggestion,
  type PriceEstimate,
  type PriceEstimateRequest,
} from '@/lib/price-suggestion';

import PriceBoost from './PriceBoost';
import PriceCheck from './PriceCheck';
import SimilarListings from './SimilarListings';

export type PriceContext = {
  unit?: string | null;
  area: number;
  hasLocation: boolean;
  cityId?: string | null;
  wardId?: string | null;
};

const million = (value: number) =>
  `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu`;

export default function PriceSuggestion({
  request,
  onApply,
  price,
  context,
  category,
}: {
  request: PriceEstimateRequest | null;
  onApply: (price: number) => void;
  price: number;
  context: PriceContext;
  category: string;
}) {
  const [result, setResult] = useState<PriceEstimate | null>(null);
  const [failure, setFailure] = useState<FailureKind | null>(null);
  const key = request ? JSON.stringify(request) : null;

  useEffect(() => {
    setResult(null);
    setFailure(null);
    if (!key) return;
    const body = JSON.parse(key);
    if (
      typeof body.lat === 'number' &&
      typeof body.lon === 'number' &&
      !isInHcmc(body.lat, body.lon)
    ) {
      setFailure('outside');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPriceSuggestion(body, controller.signal)
        .then((r) => {
          if (!controller.signal.aborted) setResult(r);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setFailure(failureKind(error));
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);

  const { unit, area, hasLocation, cityId, wardId } = context;
  const reason = result ? null : noSuggestionReason({ unit, area, hasLocation, failure });
  return (
    <View>
      {reason ? (
        <Text accessibilityLiveRegion="polite" className="mt-2 text-xs text-muted-foreground">
          {reason}
        </Text>
      ) : null}
      {result && request ? (
        <>
          <View
            accessibilityLiveRegion="polite"
            className="mt-2 gap-2 rounded-xl border border-primary-border bg-primary-soft px-3 py-2.5">
            <View className="flex-row items-start gap-3">
              <Icon name="bulb-outline" size={16} className="mt-0.5 text-primary" />
              <View className="min-w-0 flex-1">
                <Text className="text-sm font-semibold text-foreground">
                  Giá gợi ý: {formatVnd(result.estimate)} ₫ / tháng
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Khoảng giá thường gặp: {million(result.low)} – {million(result.high)}. Chỉ để tham
                  khảo.
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {sourceLine(result.trainedAt, result.marginPercent)}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => onApply(result.estimate)}
              accessibilityRole="button"
              accessibilityLabel="Dùng giá này"
              className="min-h-11 items-center justify-center self-start rounded-xl border border-primary px-4 active:opacity-70">
              <Text className="text-sm font-semibold text-primary">Dùng giá này</Text>
            </Pressable>
          </View>
          <PriceCheck price={price} range={result} onApply={onApply} />
          <PriceBoost request={request} />
        </>
      ) : null}
      <SimilarListings cityId={cityId} wardId={wardId} category={category} area={area} />
    </View>
  );
}

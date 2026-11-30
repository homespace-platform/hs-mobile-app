// Port of hs-web-app PriceBoost.tsx. /price/explain is requested only while the panel is expanded.
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { explainFactors } from '@/lib/price-assist';
import { fetchPriceExplain, type PriceEstimateRequest } from '@/lib/price-suggestion';

export default function PriceBoost({ request }: { request: PriceEstimateRequest }) {
  const [open, setOpen] = useState(false);
  const [factors, setFactors] = useState<ReturnType<typeof explainFactors> | null>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(request);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPriceExplain(JSON.parse(key), controller.signal)
        .then((r) => {
          if (controller.signal.aborted) return;
          setFailed(false);
          setFactors(explainFactors(r.factors));
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, key]);

  return (
    <View className="mt-2">
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Cách tăng giá thuê"
        className="min-h-11 justify-center self-start active:opacity-70">
        <Text className="text-sm font-semibold text-primary">
          Cách tăng giá thuê {open ? '▴' : '▾'}
        </Text>
      </Pressable>
      {open ? (
        <View
          accessibilityLiveRegion="polite"
          className="rounded-xl border border-border bg-muted px-3 py-2.5">
          {failed ? (
            <Text className="text-xs text-muted-foreground">Chưa lấy được gợi ý lúc này.</Text>
          ) : null}
          {!failed && factors === null ? (
            <Text className="text-xs text-muted-foreground">Đang tải gợi ý...</Text>
          ) : null}
          {!failed && factors?.length === 0 ? (
            <Text className="text-xs text-muted-foreground">
              Hiện chưa có gợi ý bổ sung nào cho tin này.
            </Text>
          ) : null}
          {!failed && factors && factors.length > 0 ? (
            <>
              <Text className="text-xs text-muted-foreground">
                Mức chênh lệch của giá gợi ý nếu bạn bổ sung điều này
              </Text>
              <View className="mt-1.5 gap-1">
                {factors.map((f) => (
                  <View key={f.key} className="flex-row justify-between gap-3">
                    <Text className="min-w-0 flex-1 text-sm text-foreground">{f.label}</Text>
                    <Text className="text-sm font-semibold text-foreground">{f.amount}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

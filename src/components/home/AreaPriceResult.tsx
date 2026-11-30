import { Pressable, Text, View } from 'react-native';
import { formatMillion } from '@/lib/price-area';
import type { AreaPriceState } from '@/components/home/area-price-state';

/** Plain-language result under "Xem giá ngay". Everything here is an asking price, never a deal price. */
export default function AreaPriceResult({
  state,
  areaLabel,
  categoryLabel,
  onViewList,
}: {
  state: AreaPriceState;
  areaLabel: string;
  categoryLabel: string;
  onViewList: () => void;
}) {
  if (state.status === 'idle') return null;
  const link = (text: string) => (
    <Pressable
      onPress={onViewList}
      accessibilityRole="link"
      accessibilityLabel={text}
      className="mt-3 min-h-11 justify-center self-start">
      <Text className="text-sm font-semibold text-primary">{text}</Text>
    </Pressable>
  );
  return (
    <View
      accessibilityLiveRegion="polite"
      className="mt-5 rounded-2xl border border-border bg-surface p-4">
      {state.status === 'loading' && (
        <Text className="text-sm text-muted-foreground">Đang tổng hợp giá rao…</Text>
      )}
      {state.status === 'no-area' && (
        <Text className="text-sm text-muted-foreground">
          Hãy chọn khu vực ở thanh trên cùng để xem giá rao tại đó.
        </Text>
      )}
      {state.status === 'few' && (
        <>
          <Text className="text-sm text-foreground">
            Khu vực này chưa có đủ tin để tổng hợp giá một cách công bằng.
          </Text>
          {link('Xem các tin đang đăng')}
        </>
      )}
      {state.status === 'error' && (
        <>
          <Text className="text-sm text-foreground">
            Chưa tải được số liệu lúc này. Bạn vẫn có thể xem danh sách tin.
          </Text>
          {link('Xem các tin đang đăng')}
        </>
      )}
      {state.status === 'ready' && (
        <>
          <Text className="text-xs font-semibold uppercase tracking-wider text-primary">
            Giá rao tại {areaLabel} · {categoryLabel}
          </Text>
          <Text className="mt-2 text-2xl font-bold text-foreground">
            {formatMillion(state.summary.median)}
            <Text className="text-base font-semibold text-muted-foreground"> / tháng</Text>
          </Text>
          <Text className="text-xs text-muted-foreground">
            Mức giá ở giữa: một nửa số tin rẻ hơn, một nửa đắt hơn.
          </Text>
          <View className="mt-3 gap-1.5">
            <Text className="text-sm text-foreground">
              Một nửa số tin (ở giữa) có giá từ {formatMillion(state.summary.low)} đến{' '}
              {formatMillion(state.summary.high)} / tháng.
            </Text>
            <Text className="text-sm text-foreground">
              Rẻ nhất {formatMillion(state.summary.min)} · đắt nhất{' '}
              {formatMillion(state.summary.max)} / tháng.
            </Text>
          </View>
          <Text className="mt-3 text-xs text-muted-foreground">
            Tính từ {state.summary.count} tin đang đăng
            {state.summary.total > state.summary.count
              ? ` (trong tổng số ${state.summary.total} tin, lấy các tin mới nhất)`
              : ''}
            . Đây là giá rao để tham khảo, giá thuê thực tế có thể thương lượng với chủ nhà.
          </Text>
          {link(`Xem tất cả ${state.summary.total} tin`)}
        </>
      )}
    </View>
  );
}

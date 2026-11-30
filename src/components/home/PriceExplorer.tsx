import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import Icon from '@/components/Icon';
import AreaPriceResult from '@/components/home/AreaPriceResult';
import {
  createRequestGuard,
  outcomeState,
  startState,
  type AreaPriceState,
} from '@/components/home/area-price-state';
import {
  buildAnswerView,
  type AreaForm,
  type Category,
  type RentSearch,
} from '@/lib/price-model-area';
import { fetchAreaDefaults, fetchAreaEstimate } from '@/services/priceModelAreaApi';

const CATEGORIES = [
  { label: 'Nhà nguyên căn', value: 'HOUSE' },
  { label: 'Căn hộ chung cư', value: 'APARTMENT' },
  { label: 'Phòng trọ', value: 'ROOM' },
];

const HIGHLIGHTS = [
  'Ước tính từ model học giá thuê của các tin đăng trên HomeSpace',
  'Lọc theo mức giá, diện tích và nội thất',
  'Chỉ để tham khảo, giá thực tế có thể thương lượng với chủ nhà',
  'Cập nhật theo lần huấn luyện model gần nhất',
];

function AreaMap({ cityName }: { cityName: string }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  // Embedding the map inside an iframe with a google.com baseUrl gives it a normal page origin;
  // loading the embed URL as the WebView's top-level page rendered a blank frame on Android.
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(`${cityName}, Vietnam`)}&z=12&output=embed`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${mapUrl}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></body></html>`;

  return (
    <View
      className="mt-5 overflow-hidden rounded-2xl border border-border bg-surface"
      style={{ height: 220 }}>
      {state === 'error' ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-sm font-semibold text-foreground">Không tải được bản đồ</Text>
          <Pressable
            onPress={() => {
              setState('loading');
              setAttempt((value) => value + 1);
            }}
            accessibilityRole="button"
            className="mt-3 min-h-11 justify-center rounded-xl bg-brand px-5">
            <Text className="text-sm font-bold text-on-brand">Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <WebView
            key={attempt}
            source={{ html, baseUrl: 'https://www.google.com' }}
            originWhitelist={['https://*', 'about:*']}
            javaScriptEnabled
            domStorageEnabled
            nestedScrollEnabled
            scrollEnabled={false}
            onLoadEnd={() => setState((current) => (current === 'error' ? current : 'ready'))}
            onError={() => setState('error')}
            onHttpError={() => setState('error')}
            style={{ flex: 1 }}
            accessibilityLabel={`Bản đồ khu vực ${cityName}`}
          />
          {state === 'loading' ? (
            <View className="absolute inset-0 items-center justify-center bg-surface">
              <ActivityIndicator className="text-primary" />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

export default function PriceExplorer({
  cityCode,
  cityName,
  wardId,
  wardName,
  onViewPrice,
}: {
  cityCode: string;
  cityName: string;
  /** Selected ward (optional); used exactly like web's wardId/wardName. */
  wardId?: string;
  wardName?: string;
  onViewPrice: (category: string, search?: RentSearch) => void;
}) {
  const [category, setCategory] = useState('APARTMENT');
  const [priceState, setPriceState] = useState<AreaPriceState>({ status: 'idle' });
  const guard = useRef(createRequestGuard()).current;

  // A result belongs to one category: switching the chip clears it and ignores any answer still on its way.
  const selectCategory = (value: string) => {
    guard.invalidate();
    setCategory(value);
    setPriceState({ status: 'idle' });
  };

  const labelOf = (value: string) => CATEGORIES.find((item) => item.value === value)?.label ?? '';

  const handleViewPrice = async () => {
    const first = startState(cityCode, wardId);
    setPriceState(first);
    if (first.status !== 'loading' || !wardId) return;
    const id = guard.next();
    const defaults = await fetchAreaDefaults(wardId, category as Category); // null on any failure
    if (!guard.isCurrent(id)) return;
    setPriceState(
      outcomeState(
        defaults,
        defaults ? buildAnswerView(defaults.answer, labelOf(category), wardName ?? '') : null
      )
    );
  };

  // The visitor changed the form: the trained model prices it now. Ward and category are the ones the shown result belongs to.
  const estimateForForm = async (ward: string, forCategory: Category, form: AreaForm) => {
    const result = await fetchAreaEstimate(ward, forCategory, form);
    return 'answer' in result
      ? {
          view: buildAnswerView(result.answer, labelOf(forCategory), wardName ?? ''),
          answer: result.answer,
        }
      : result;
  };

  return (
    <View className="mt-8 px-5">
      <Text className="text-xs font-semibold uppercase tracking-wider text-primary">
        Giá thuê tham khảo
      </Text>
      <Text className="mt-1 text-xl font-bold text-foreground">Tham khảo giá thuê nhà</Text>
      <Text className="mt-1 text-sm leading-5 text-muted-foreground">
        Xem giá thuê ước tính tại khu vực bạn đã chọn ở trên
      </Text>
      <View className="mt-4 flex-row flex-wrap gap-2">
        {CATEGORIES.map((item) => {
          const active = category === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => selectCategory(item.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={`min-h-11 justify-center rounded-full px-4 ${active ? 'bg-brand' : 'border border-border bg-surface'}`}>
              <Text
                className={`text-sm font-semibold ${active ? 'text-on-brand' : 'text-secondary'}`}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={() => void handleViewPrice()}
        accessibilityRole="button"
        className="mt-4 min-h-12 items-center justify-center rounded-xl bg-brand">
        <Text className="font-bold text-on-brand">Xem giá ngay</Text>
      </Pressable>
      <AreaPriceResult
        state={priceState}
        estimate={estimateForForm}
        onViewList={() => onViewPrice(category)}
        onSearch={(search) => onViewPrice(category, search)}
      />
      <View className="mt-6 gap-3">
        {HIGHLIGHTS.map((text) => (
          <View key={text} className="flex-row items-start gap-2.5">
            <Icon name="checkmark-circle" size={16} className="mt-1 text-primary" />
            <Text className="flex-1 text-sm leading-6 text-foreground">{text}</Text>
          </View>
        ))}
      </View>
      <AreaMap key={cityCode} cityName={cityName} />
    </View>
  );
}

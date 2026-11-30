import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import {
  AREA_INVALID,
  AREA_LABEL,
  BATHROOM_LABEL,
  BEDROOM_LABEL,
  COUNT_INVALID,
  FORM_HINT,
  FURNISHING_LABEL,
  FURNISHING_OPTIONS,
  SEARCH_BUTTON,
  WARD_HINT,
  formFields,
  parseAreaM2,
  parseCount,
  rentSearchFor,
  type AnswerView,
  type AreaDefaults,
  type AreaForm,
  type Category,
  type Furnishing,
  type PriceAnswer,
  type RentSearch,
} from '@/lib/price-model-area';
import type { AreaPriceState } from '@/components/home/area-price-state';

/** The shown answer, or a message for the visitor (for example: the values are outside what the model has learned). */
type Estimate = (
  wardId: string,
  category: Category,
  form: AreaForm
) => Promise<{ view: AnswerView; answer: PriceAnswer } | { message: string }>;

const INPUT =
  'min-h-11 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground selection:text-primary placeholder:text-subtle';

function Field({
  label,
  value,
  onChange,
  keyboardType,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  keyboardType: 'decimal-pad' | 'number-pad';
}) {
  return (
    <View className="flex-1">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        className={`mt-1 ${INPUT}`}
      />
    </View>
  );
}

/** The answer plus the pre-filled form: the visitor changes what differs from the common values and asks the model again. */
function AnswerPanel({
  defaults,
  first,
  estimate,
  onSearch,
}: {
  defaults: AreaDefaults;
  first: AnswerView;
  estimate: Estimate;
  onSearch: (search: RentSearch) => void;
}) {
  const [view, setView] = useState<AnswerView | null>(first);
  // What the shown price belongs to: "search from this range" must use these, not the half-edited fields below.
  const [shown, setShown] = useState<{ answer: PriceAnswer; form: AreaForm } | null>({
    answer: defaults.answer,
    form: defaults.form,
  });
  const [area, setArea] = useState(String(defaults.form.areaM2).replace('.', ','));
  const [bedrooms, setBedrooms] = useState(String(defaults.form.bedroomCount ?? ''));
  const [bathrooms, setBathrooms] = useState(String(defaults.form.bathroomCount ?? ''));
  const [furnishing, setFurnishing] = useState<Furnishing>(defaults.form.furnishingStatus);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = formFields(defaults.category);

  const submit = async () => {
    const areaM2 = parseAreaM2(area);
    const bedroomCount = fields.includes('bedrooms') ? parseCount(bedrooms) : null;
    const bathroomCount = fields.includes('bathrooms') ? parseCount(bathrooms) : null;
    if (areaM2 === null) return setProblem(AREA_INVALID);
    if (
      (fields.includes('bedrooms') && bedroomCount === null) ||
      (fields.includes('bathrooms') && bathroomCount === null)
    )
      return setProblem(COUNT_INVALID);
    setProblem(null);
    setBusy(true);
    const form = { areaM2, bedroomCount, bathroomCount, furnishingStatus: furnishing };
    const next = await estimate(defaults.wardId, defaults.category, form);
    setBusy(false);
    if ('view' in next) {
      setView(next.view);
      setShown({ answer: next.answer, form });
    } else {
      setView(null); // never leave an old price next to a message that says these values cannot be priced
      setShown(null);
      setProblem(next.message);
    }
  };

  return (
    <>
      {view ? (
        <>
          <Text className="text-xs font-semibold uppercase tracking-wider text-primary">
            {view.title}
          </Text>
          <Text className="mt-1 text-xs text-muted-foreground">{view.subtitle}</Text>
          <Text className="mt-2 text-2xl font-bold text-foreground">{view.estimateLine}</Text>
          <Text className="text-sm text-foreground">{view.rangeLine}</Text>
          <Text className="text-xs text-muted-foreground">{view.perM2Line}</Text>
          {shown ? (
            <Pressable
              onPress={() =>
                onSearch(
                  rentSearchFor(defaults.category, shown.answer.low, shown.answer.high, shown.form)
                )
              }
              accessibilityRole="button"
              accessibilityLabel={SEARCH_BUTTON}
              className="mt-3 min-h-11 items-center justify-center self-start rounded-xl border border-primary px-4">
              <Text className="text-sm font-semibold text-primary">{SEARCH_BUTTON}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      <View className="mt-4 border-t border-border pt-4">
        <Text className="text-xs text-muted-foreground">{FORM_HINT}</Text>
        <View className="mt-3 flex-row gap-3">
          <Field label={AREA_LABEL} value={area} onChange={setArea} keyboardType="decimal-pad" />
          {fields.includes('bedrooms') ? (
            <Field
              label={BEDROOM_LABEL}
              value={bedrooms}
              onChange={setBedrooms}
              keyboardType="number-pad"
            />
          ) : null}
          {fields.includes('bathrooms') ? (
            <Field
              label={BATHROOM_LABEL}
              value={bathrooms}
              onChange={setBathrooms}
              keyboardType="number-pad"
            />
          ) : null}
        </View>
        <Text className="mt-3 text-sm font-semibold text-foreground">{FURNISHING_LABEL}</Text>
        <View className="mt-1 flex-row flex-wrap gap-2">
          {FURNISHING_OPTIONS.map((option) => {
            const active = furnishing === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setFurnishing(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={`min-h-11 justify-center rounded-full px-4 ${active ? 'bg-brand' : 'border border-border bg-surface'}`}>
                <Text
                  className={`text-sm font-semibold ${active ? 'text-on-brand' : 'text-secondary'}`}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => void submit()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Tính lại giá"
          className={`mt-3 min-h-11 items-center justify-center rounded-xl bg-brand px-4 ${busy ? 'opacity-60' : ''}`}>
          {busy ? (
            <ActivityIndicator className="text-on-brand" />
          ) : (
            <Text className="text-sm font-semibold text-on-brand">Tính lại giá</Text>
          )}
        </Pressable>
        {problem ? (
          <Text accessibilityRole="alert" className="mt-2 text-sm text-danger">
            {problem}
          </Text>
        ) : null}
      </View>
      {view ? <Text className="mt-3 text-xs text-muted-foreground">{view.footnote}</Text> : null}
    </>
  );
}

/** Plain-language result under "Xem giá ngay". The numbers are the trained model's estimate for a typical unit. */
export default function AreaPriceResult({
  state,
  onViewList,
  onSearch,
  estimate,
}: {
  state: AreaPriceState;
  onViewList: () => void;
  onSearch: (search: RentSearch) => void;
  estimate: Estimate;
}) {
  if (state.status === 'idle') return null;
  const link = (
    <Pressable
      onPress={onViewList}
      accessibilityRole="link"
      accessibilityLabel="Xem các tin đang đăng"
      className="mt-3 min-h-11 justify-center self-start">
      <Text className="text-sm font-semibold text-primary">Xem các tin đang đăng</Text>
    </Pressable>
  );
  return (
    <View
      accessibilityLiveRegion="polite"
      className="mt-5 rounded-2xl border border-border bg-surface p-4">
      {state.status === 'loading' && (
        <Text className="text-sm text-muted-foreground">Đang lấy giá ước tính…</Text>
      )}
      {state.status === 'no-area' && (
        <Text className="text-sm text-muted-foreground">
          Hãy chọn khu vực ở thanh trên cùng để xem giá ước tính tại đó.
        </Text>
      )}
      {state.status === 'no-ward' && (
        <Text className="text-sm text-muted-foreground">{WARD_HINT}</Text>
      )}
      {state.status === 'unavailable' && (
        <>
          <Text className="text-sm text-foreground">
            Chưa có số liệu ước tính cho khu vực này. Bạn vẫn có thể xem các tin đang đăng.
          </Text>
          {link}
        </>
      )}
      {state.status === 'ready' && (
        <>
          <AnswerPanel
            key={`${state.defaults.wardId}-${state.defaults.category}`}
            defaults={state.defaults}
            first={state.view}
            estimate={estimate}
            onSearch={onSearch}
          />
          {link}
        </>
      )}
    </View>
  );
}

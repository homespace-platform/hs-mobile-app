import { Pressable, Text, View } from 'react-native';

import { Anchor } from '@/components/rental/contract/anchors';
import DateField from '@/components/rental/shared/DateField';
import {
  canChangeCategory,
  getTodayDateString,
  PROPERTY_CATEGORIES,
  type ListingEditorMode,
  type PropertyCategoryKey,
} from '@/lib/listing-form';

import MediaField from './MediaField';
import { FieldLabel, Section, TextField, type SectionProps } from './ui';

export default function BasicInfoSection({
  mode,
  saving,
  onRequestCategory,
  ...props
}: SectionProps & {
  mode: ListingEditorMode;
  saving: boolean;
  onRequestCategory: (category: PropertyCategoryKey) => void;
}) {
  const { state, update, errors } = props;
  const { basicInfo } = state;
  const locked = !canChangeCategory(state, mode);
  const set = (patch: Partial<typeof basicInfo>) =>
    update((s) => ({ ...s, basicInfo: { ...s.basicInfo, ...patch } }));

  return (
    <Section
      title="Thông tin cơ bản"
      description="Thông tin chung, hình ảnh và loại hình cho thuê.">
      <Anchor id="title">
        <TextField
          label="Tiêu đề tin đăng *"
          value={basicInfo.title}
          // Wraps like a paragraph, but stays one line of text as on web.
          onChangeText={(title) => set({ title: title.replace(/[\r\n]+/g, ' ') })}
          submitBehavior="blurAndSubmit"
          placeholder="Ví dụ: Căn hộ 2PN cao cấp view sông thoáng mát tại Vinhomes Central Park"
          maxLength={150}
          multiline
          error={errors.title}
          hint={`Rõ ràng, hấp dẫn (tối thiểu 15 ký tự). ${basicInfo.title.length}/150`}
        />
      </Anchor>
      <MediaField {...props} saving={saving} />
      <View className="gap-2">
        <FieldLabel text="Loại hình *" />
        {PROPERTY_CATEGORIES.map((category) => {
          const active = basicInfo.category === category.key;
          return (
            <Pressable
              key={category.key}
              disabled={locked}
              onPress={() => onRequestCategory(category.key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, disabled: locked }}
              className={`min-h-12 justify-center rounded-xl border px-4 py-2.5 ${active ? 'border-primary bg-primary-soft' : 'border-border bg-surface'} ${locked && !active ? 'opacity-50' : ''}`}>
              <Text className={`text-sm font-bold ${active ? 'text-primary' : 'text-foreground'}`}>
                {category.label}
                {active && basicInfo.branchId ? ' · Theo chi nhánh' : ''}
              </Text>
            </Pressable>
          );
        })}
        {locked ? (
          <Text className="text-xs leading-5 text-warning">
            {mode === 'edit'
              ? 'Loại hình được cố định sau khi tạo bài đăng.'
              : 'Loại hình được chọn tự động theo chi nhánh và không thể chỉnh sửa.'}
          </Text>
        ) : null}
      </View>
      <Anchor id="availableDate">
        <DateField
          label="Ngày có thể vào thuê / bàn giao *"
          value={basicInfo.availableDate}
          min={getTodayDateString()}
          onChange={(availableDate) => set({ availableDate })}
          error={errors.availableDate}
          hint={
            mode === 'edit' && basicInfo.availableDate < getTodayDateString()
              ? 'Ngày đã đăng được giữ nguyên nếu bạn không đổi.'
              : 'Từ hôm nay trở đi.'
          }
        />
      </Anchor>
    </Section>
  );
}

// Mobile counterpart of hs-web-app/components/chat/AiAppointmentCards.tsx. "Mở lịch này" opens the
// app screen of the role-correct web path (appointmentHref), like a notification link does.
import { Pressable, Text, View } from 'react-native';
import Icon from '@/components/Icon';
import type { AiAppointmentCard } from '@/services/aiApi';
import {
  appointmentHref,
  appointmentStateText,
  currentScheduleText,
  formatReadAt,
  proposedScheduleText,
  safeAppointmentCards,
} from '@/lib/ai-appointment-cards';

export function AiAppointmentCardView({
  card,
  position,
  onOpenPath,
}: {
  card: AiAppointmentCard;
  position: number;
  onOpenPath: (path: string) => void;
}) {
  const href = appointmentHref(card);
  const current = currentScheduleText(card);
  const proposed = proposedScheduleText(card);
  const readAt = formatReadAt(card.readAt);
  return (
    <View
      accessibilityLabel={`Lịch xem nhà ${position}`}
      className="rounded-xl border border-border bg-surface p-3">
      <View className="flex-row items-start gap-2">
        <Icon name="calendar-outline" size={16} className="mt-0.5 text-primary" />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-sm font-semibold text-foreground">
            {card.listingTitle}
          </Text>
          {card.listingAddress ? (
            <Text numberOfLines={2} className="text-xs text-muted-foreground">
              {card.listingAddress}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="mt-2 flex-row flex-wrap gap-1.5">
        <Text className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
          Bạn là {card.roleLabel.toLowerCase()}
        </Text>
        <Text className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">
          {appointmentStateText(card)}
        </Text>
      </View>
      {current ? (
        <Text className="mt-2 text-xs text-muted-foreground">
          Thời gian hiện tại: <Text className="font-medium text-foreground">{current}</Text>
        </Text>
      ) : null}
      {proposed ? (
        <Text className="mt-1 rounded-lg bg-warning-soft px-2 py-1 text-xs text-warning">
          Đề xuất đổi sang {proposed} (chưa được duyệt, lịch hiện tại vẫn giữ nguyên)
        </Text>
      ) : card.rescheduleRequested ? (
        <Text className="mt-1 text-xs text-muted-foreground">
          Đang có đề xuất đổi giờ chờ xử lý.
        </Text>
      ) : null}
      <View className="mt-2 flex-row items-center justify-between gap-2">
        <Text className="text-[10px] text-muted-foreground">
          {readAt ? `Đọc lúc ${readAt}` : ''}
        </Text>
        {href ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenPath(href)}
            className="min-h-9 justify-center rounded-lg border border-primary px-2.5">
            <Text className="text-xs font-medium text-primary">Mở lịch này</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function AiAppointmentCards({
  cards,
  onOpenPath,
}: {
  cards?: unknown;
  onOpenPath: (path: string) => void;
}) {
  const safe = safeAppointmentCards(cards);
  if (!safe.length) return null;
  return (
    <View className="mt-3" accessibilityLabel="Lịch xem nhà liên quan">
      <Text className="mb-2 text-[11px] text-muted-foreground">
        Thông tin tại thời điểm trả lời; trang lịch xem nhà luôn hiển thị trạng thái mới nhất.
      </Text>
      <View className="gap-2">
        {safe.map((card, index) => (
          <AiAppointmentCardView
            key={card.appointmentId}
            card={card}
            position={index + 1}
            onOpenPath={onOpenPath}
          />
        ))}
      </View>
    </View>
  );
}

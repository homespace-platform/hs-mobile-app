// Mobile counterpart of hs-web-app/components/chat/AiContractCards.tsx. "Xem hợp đồng" opens the
// app screen of the role-correct web path (contractHref), like a notification link does.
import { Pressable, Text, View } from 'react-native';
import Icon from '@/components/Icon';
import type { AiContractCard as Card } from '@/services/aiApi';
import {
  contractHref,
  formatCardDate,
  formatReadAt,
  safeContractCards,
} from '@/lib/ai-contract-cards';

export function AiContractCard({
  card,
  position,
  onOpenPath,
}: {
  card: Card;
  position: number;
  onOpenPath: (path: string) => void;
}) {
  const href = contractHref(card);
  const start = formatCardDate(card.leaseStart);
  const last = formatCardDate(card.lastRentalDay);
  const readAt = formatReadAt(card.readAt);
  return (
    <View
      accessibilityLabel={`Hợp đồng ${position}`}
      className="rounded-xl border border-border bg-surface p-3">
      <View className="flex-row items-start gap-2">
        <Icon name="document-text-outline" size={16} className="mt-0.5 text-primary" />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-sm font-semibold text-foreground">
            Hợp đồng {position}: {card.contractNumber}
          </Text>
          {card.property ? (
            <Text numberOfLines={2} className="text-xs text-muted-foreground">
              {card.property}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="mt-2 flex-row flex-wrap gap-1.5">
        <Text className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
          Bạn là {card.roleLabel.toLowerCase()}
        </Text>
        <Text className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">
          {card.statusLabel}
        </Text>
        {card.phaseLabel && card.phaseLabel !== card.statusLabel ? (
          <Text className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">
            {card.phaseLabel}
          </Text>
        ) : null}
      </View>
      {start || last ? (
        <Text className="mt-2 text-xs text-muted-foreground">
          Thời hạn thuê: {start ?? 'chưa rõ'} – {last ?? 'chưa rõ'} (ngày thuê cuối)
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
            <Text className="text-xs font-medium text-primary">Xem hợp đồng</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function AiContractCards({
  cards,
  onOpenPath,
}: {
  cards?: unknown;
  onOpenPath: (path: string) => void;
}) {
  const safe = safeContractCards(cards);
  if (!safe.length) return null;
  return (
    <View className="mt-3" accessibilityLabel="Hợp đồng liên quan">
      <Text className="mb-2 text-[11px] text-muted-foreground">
        Thông tin tại thời điểm trả lời; trang hợp đồng luôn hiển thị trạng thái mới nhất.
      </Text>
      <View className="gap-2">
        {safe.map((card, index) => (
          <AiContractCard
            key={card.contractId}
            card={card}
            position={index + 1}
            onOpenPath={onOpenPath}
          />
        ))}
      </View>
    </View>
  );
}

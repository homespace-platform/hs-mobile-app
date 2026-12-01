// Mobile counterpart of hs-web-app/components/chat/AiRagTopicModal.tsx.
import { Pressable, Text, View } from 'react-native';
import Icon from '@/components/Icon';
import ModalShell from '@/components/rental/shared/ModalShell';
import type { AiRagTopic } from '@/lib/ai-rag-topics';

export default function AiRagTopicModal({
  topic,
  disabled,
  onPick,
  onClose,
}: {
  topic: AiRagTopic | null;
  disabled?: boolean;
  onPick: (question: string) => void;
  onClose: () => void;
}) {
  if (!topic) return null;
  return (
    <ModalShell title={topic.title} onClose={onClose}>
      <Text className="mb-3 text-xs text-muted-foreground">
        {topic.desc}. Chọn một câu hỏi để gửi cho trợ lý AI.
      </Text>
      <View className="gap-1.5">
        {topic.questions.map((question) => (
          <Pressable
            key={question}
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => {
              onPick(question);
              onClose();
            }}
            className="min-h-11 flex-row items-start gap-2 rounded-xl border border-border bg-background px-3 py-2.5 active:bg-primary-soft disabled:opacity-50">
            <Icon name="help-circle-outline" size={16} className="mt-0.5 text-primary" />
            <Text className="flex-1 text-sm text-foreground">{question}</Text>
          </Pressable>
        ))}
      </View>
    </ModalShell>
  );
}

// Home's "Tìm kiếm nhanh AI" box (web components/home/AiSearchBar.tsx). The conversation itself opens
// in the Messages tab, AI channel, instead of inline on Home.
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAssistantStatus } from '@/hooks/useAssistantStatus';
import Icon from '@/components/Icon';

export default function HomeAiPanel({ onAsk }: { onAsk: (question: string) => void }) {
  const { notice } = useAssistantStatus();
  const [draft, setDraft] = useState('');
  const question = draft.trim();

  function send() {
    if (!question || question.length > 500) return;
    onAsk(question);
    setDraft('');
  }

  return (
    <View className="mt-5 rounded-2xl border border-primary-border bg-surface p-4">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Icon name="sparkles-outline" size={20} className="text-primary" />
          <Text className="text-sm font-bold text-primary">Tìm kiếm nhanh AI</Text>
        </View>
        {!notice && <Text className="text-xs text-muted-foreground">Hỏi AI ngay tại đây</Text>}
      </View>
      {notice ? (
        <Text accessibilityLiveRegion="polite" className="mt-2 text-sm leading-5 text-foreground">
          {notice}
        </Text>
      ) : (
        <>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ví dụ: Mình cần phòng cho 2 người, dưới 4 triệu, có ban công ở Phú Lợi…"
            multiline
            maxLength={500}
            accessibilityLabel="Mô tả nhu cầu tìm nơi ở hoặc hỏi HomeSpace AI"
            className="mt-3 min-h-16 rounded-xl bg-muted px-4 py-3 text-sm text-foreground placeholder:text-subtle"
          />
          <Pressable
            onPress={send}
            disabled={!question}
            accessibilityRole="button"
            className={`mt-3 min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-brand px-4 ${question ? '' : 'opacity-50'}`}>
            <Icon name="sparkles" size={17} className="text-on-brand" />
            <Text className="font-bold text-on-brand">Tìm kiếm nhanh AI</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

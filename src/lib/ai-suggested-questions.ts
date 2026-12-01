// Port of hs-web-app/lib/ai-suggested-questions.ts: chips come only from the last AI message.
type Msg = { sender: 'me' | 'them'; content: string; suggestedQuestions?: string[] };

export const RENTER_STARTER_QUESTIONS = [
  'Bạn có thể giúp tôi tìm phòng phù hợp không?',
  'Tôi cần dự trù những khoản nào ngoài tiền thuê?',
  'Tôi chưa biết nên chọn khu vực nào, bạn tư vấn giúp được không?',
];

const norm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

export function suggestedQuestions(messages: Msg[]): string[] {
  const latest = messages.at(-1);
  if (!latest) return RENTER_STARTER_QUESTIONS;
  if (latest.sender !== 'them') return [];
  const asked = messages.findLast((m) => m.sender === 'me');
  const askedKey = asked ? norm(asked.content) : '';
  return [
    ...new Set(
      (latest.suggestedQuestions ?? [])
        .filter(
          (text): text is string =>
            typeof text === 'string' &&
            text.trim().length > 0 &&
            text.length <= 500 &&
            !/[\[\]{}<>]|\.{3}|…/.test(text)
        )
        .map((text) => text.trim())
    ),
  ]
    .filter((text) => norm(text) !== askedKey)
    .slice(0, 4);
}

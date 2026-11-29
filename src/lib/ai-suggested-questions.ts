// Mirrors hs-web-app/lib/ai-suggested-questions.ts: chips come only from the last AI message.
type Msg = { role: 'user' | 'assistant'; content: string; suggestedQuestions?: string[] };

const norm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

export function suggestedQuestions(messages: Msg[]): string[] {
  const latest = messages.at(-1);
  if (latest?.role !== 'assistant') return [];
  const asked = messages.findLast((m) => m.role === 'user');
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

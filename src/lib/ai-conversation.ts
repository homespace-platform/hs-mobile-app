// Port of hs-web-app/lib/ai-conversation.ts plus the AI fields of web types/chat.type.ts.
import type {
  AiAnswerStatus,
  AiAppointmentCard,
  AiContractCard,
  AiConversationDetail,
  AiConversationMessage,
  AiConversationSummary,
} from '@/services/aiApi';

export type AiChatMessage = {
  id: string;
  sender: 'me' | 'them';
  content: string;
  timestamp: string;
  createdAt?: string;
  aiStatus?: AiAnswerStatus;
  listingIds?: string[];
  listingPositions?: Record<string, number>;
  contractCards?: AiContractCard[];
  appointmentCards?: AiAppointmentCard[];
  dataSources?: string[];
  suggestedQuestions?: string[];
};

export type AiChatSession = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  isPinned?: boolean;
  messages: AiChatMessage[];
  messagesLoaded?: boolean;
};

export const NEW_AI_SESSION_TITLE = 'Đoạn chat mới';

export function aiTime(value: string | Date = new Date()) {
  return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function toChatMessage(message: AiConversationMessage): AiChatMessage {
  const ai = message.role === 'assistant';
  return {
    id: message.id,
    sender: ai ? 'them' : 'me',
    content: message.content,
    timestamp: aiTime(message.createdAt),
    createdAt: message.createdAt,
    aiStatus: message.status ?? undefined,
    listingIds: ai ? message.listingIds : undefined,
    listingPositions: ai ? message.listingPositions : undefined,
    contractCards: ai ? message.contractCards : undefined,
    appointmentCards: ai ? message.appointmentCards : undefined,
    dataSources: ai ? message.dataSources : undefined,
    suggestedQuestions: ai ? message.suggestedQuestions : undefined,
  };
}

export function toAiSession(
  conversation: AiConversationSummary | AiConversationDetail
): AiChatSession {
  return {
    id: conversation.id,
    title: conversation.title,
    createdAt: new Date(conversation.createdAt).toLocaleDateString('vi-VN'),
    updatedAt: conversation.updatedAt,
    isPinned: conversation.isPinned,
    messages: 'messages' in conversation ? conversation.messages.map(toChatMessage) : [],
    messagesLoaded: 'messages' in conversation,
  };
}

/** Web sidebar: "Đã ghim" above "Gần đây", server order kept inside each group. */
export function groupAiSessions<T extends { isPinned?: boolean }>(sessions: readonly T[]) {
  return {
    pinned: sessions.filter((s) => s.isPinned),
    recent: sessions.filter((s) => !s.isPinned),
  };
}

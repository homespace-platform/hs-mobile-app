import axiosClient from '@/lib/axios-client';
import type { ApiResponse } from '@/types/api';

export type RelatedListing = {
  id: string;
  title: string;
  price: string;
  location: string;
  image: string;
  bedrooms?: number;
  area?: number;
  verified?: boolean;
};

export type ChatConversation = {
  id: string;
  /** Ids of every legacy row of this participant (set by dedupeConversationsByParticipant). */
  siblingIds?: string[];
  participantId: string;
  participantName?: string;
  participantAvatar?: string;
  participantEmail?: string;
  listing?: RelatedListing;
  lastMessage?: string;
  lastMessageAt?: string;
  lastMessageId?: string;
  lastMessageSenderId?: string;
  unreadCount: number;
  participantRole?: 'TENANT' | 'LANDLORD';
};

export type ChatAttachment = {
  storageId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  listing?: RelatedListing;
  createdAt: string;
  attachments?: ChatAttachment[];
  call?: ChatCallHistory;
};

export type ChatCallHistory = {
  callId: string;
  callerId: string;
  mode: 'audio' | 'video';
  status: 'missed' | 'declined' | 'cancelled' | 'ended' | 'failed';
};

type MessagePage = { items: ChatMessage[]; nextBefore?: string };
type ParticipantProfile = { displayName?: string; email?: string; avatarUrl?: string };

export async function getChatParticipantProfile(userId: string) {
  const response = await axiosClient.get<ApiResponse<{
    firstName?: string;
    lastName?: string;
    username: string;
    avatarUrl?: string | null;
  }>>('/api/v1/users/' + encodeURIComponent(userId) + '/profile');
  const profile = response.data.result;
  return {
    participantName: [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() ||
      profile.username,
    participantAvatar: profile.avatarUrl || undefined,
  };
}

export async function createConversation(
  participantId: string,
  listing?: RelatedListing,
  participantProfile?: ParticipantProfile
) {
  const response = await axiosClient.post<ApiResponse<ChatConversation>>(
    '/api/v1/chat/conversations',
    {
      participantId,
      ...(listing ? { listing } : {}),
      ...(participantProfile ? { participantProfile } : {}),
    }
  );
  return response.data.result;
}

export async function listConversations() {
  const response = await axiosClient.get<ApiResponse<ChatConversation[]>>(
    '/api/v1/chat/conversations',
    { params: { limit: 30 } }
  );
  return response.data.result ?? [];
}

export async function listMessages(
  conversationId: string,
  options: { before?: string; search?: string; media?: 'images'; limit?: number } = {}
) {
  const response = await axiosClient.get<ApiResponse<MessagePage>>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    { params: { limit: options.limit ?? 50, ...options } }
  );
  return response.data.result;
}

export async function sendMessage(
  conversationId: string,
  content: string,
  listing?: RelatedListing,
  senderProfile?: ParticipantProfile,
  attachments?: ChatAttachment[]
) {
  const response = await axiosClient.post<ApiResponse<ChatMessage>>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      content,
      ...(listing ? { listing } : {}),
      ...(senderProfile ? { senderProfile } : {}),
      ...(attachments?.length ? { attachments } : {}),
    }
  );
  return response.data.result;
}

export async function markConversationRead(conversationId: string) {
  await axiosClient.patch(`/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/read`);
}

export async function updateParticipantRole(conversationId: string, role: 'TENANT' | 'LANDLORD') {
  const response = await axiosClient.patch<ApiResponse<ChatConversation>>(
    `/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/participant-role`,
    { role }
  );
  return response.data.result;
}

// Removes the conversation for the caller only; 204 and idempotent.
export async function deleteConversation(conversationId: string) {
  await axiosClient.delete(`/api/v1/chat/conversations/${encodeURIComponent(conversationId)}`);
}

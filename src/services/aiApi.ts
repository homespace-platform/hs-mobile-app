// Port of hs-web-app/services/ai.service.ts and types/ai.type.ts (signed-in agent only).
import axiosClient from '@/lib/axios-client';
import type { ApiResponse } from '@/types/api';

export type AiAnswerStatus =
  | 'ANSWERED'
  | 'NO_RESULTS'
  | 'TOOL_UNAVAILABLE'
  | 'GENERAL_ANSWER'
  | 'NO_EVIDENCE'
  | 'OUT_OF_SCOPE'
  | 'GENERATION_UNAVAILABLE'
  | 'LOGIN_REQUIRED'
  | 'NEEDS_CLARIFICATION'
  | 'NOT_FOUND';

/** Built by the AI service from a verified Core projection. It carries no URL. */
export type AiContractCard = {
  contractId: string;
  contractNumber: string;
  property?: string | null;
  askerRole: 'LANDLORD' | 'TENANT';
  roleLabel: string;
  status: string;
  statusLabel: string;
  leasePhase: string;
  phaseLabel: string;
  leaseStart?: string | null;
  leaseEndExclusive?: string | null;
  lastRentalDay?: string | null;
  readAt?: string | null;
  source?: string;
};

/** Built by the AI service from a verified Core projection. It carries no URL. */
export type AiAppointmentCard = {
  appointmentId: string;
  requesterRole: 'OWNER' | 'RENTER';
  roleLabel: string;
  listingId?: string | null;
  listingTitle: string;
  listingAddress?: string | null;
  date?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status: string;
  statusLabel: string;
  temporalPhase?: string | null;
  phaseLabel?: string | null;
  statusSyncPending?: boolean;
  rescheduleRequested?: boolean;
  proposedDate?: string | null;
  proposedStartTime?: string | null;
  proposedEndTime?: string | null;
  readAt?: string | null;
  source?: string;
};

export type AiCitation = {
  documentId: string;
  version: string;
  title: string;
  heading: string;
  chunkId: string;
  snippet?: string;
};

export type AiAskResponse = {
  answer: string;
  status: AiAnswerStatus;
  citations: AiCitation[];
  requestId: string;
  listingIds?: string[];
  listingPositions?: Record<string, number>;
  contractCards?: AiContractCard[];
  appointmentCards?: AiAppointmentCard[];
  dataSources?: string[];
  suggestedQuestions?: string[];
};

export type AiConversationSummary = {
  id: string;
  title: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AiConversationMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status?: AiAnswerStatus | null;
  createdAt: string;
  listingIds?: string[];
  listingPositions?: Record<string, number>;
  contractCards?: AiContractCard[];
  appointmentCards?: AiAppointmentCard[];
  dataSources?: string[];
  suggestedQuestions?: string[];
};

export type AiConversationDetail = AiConversationSummary & { messages: AiConversationMessage[] };

const PREFIX = '/api/v1/ai/agent';

export async function getAssistantStatus() {
  const response = await axiosClient.get<ApiResponse<{ enabled: boolean }>>(
    '/api/v1/ai/guest/agent/status',
    { timeout: 8000 }
  );
  return response.data.result.enabled;
}
const path = (id: string) => `${PREFIX}/conversations/${encodeURIComponent(id)}`;

export async function listAiConversations() {
  const response = await axiosClient.get<ApiResponse<AiConversationSummary[]>>(
    `${PREFIX}/conversations`
  );
  return response.data.result ?? [];
}

export async function createAiConversation() {
  const response = await axiosClient.post<ApiResponse<AiConversationDetail>>(
    `${PREFIX}/conversations`
  );
  return response.data.result;
}

export async function getAiConversation(id: string) {
  const response = await axiosClient.get<ApiResponse<AiConversationDetail>>(path(id));
  return response.data.result;
}

export async function setAiConversationPinned(id: string, isPinned: boolean) {
  const response = await axiosClient.patch<ApiResponse<AiConversationSummary>>(`${path(id)}/pin`, {
    isPinned,
  });
  return response.data.result;
}

export async function deleteAiConversation(id: string) {
  await axiosClient.delete(path(id));
}

export async function deleteAllAiConversations() {
  await axiosClient.delete(`${PREFIX}/conversations`);
}

export async function askAi(question: string, conversationId: string) {
  const response = await axiosClient.post<ApiResponse<AiAskResponse>>(
    `${PREFIX}/ask`,
    { question, conversationId },
    { timeout: 120000 }
  );
  return response.data.result;
}

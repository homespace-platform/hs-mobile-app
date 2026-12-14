import type { ApiResponse } from '@/types/api';
import axiosClient from './client';

export type ManagementAction =
  | 'REQUEST_STOP'
  | 'APPROVE_STOP'
  | 'DECLINE_STOP'
  | 'WITHDRAW_STOP'
  | 'KEEP_ACTIVE'
  | 'REQUEST_RESUME'
  | 'APPROVE_RESUME'
  | 'DECLINE_RESUME'
  | 'WITHDRAW_RESUME'
  | 'CONTINUE_LEASE'
  | 'TERMINATE'
  | 'HANDOVER';

export type Management = {
  status: 'MANAGED' | 'STOP_REQUESTED' | 'EXTERNAL_MANAGEMENT' | 'PAUSED_INACTIVITY';
  revision: number;
  actions: ManagementAction[];
  effectiveOn?: string;
  respondBy?: string;
  warningAt?: string;
  complaintId?: string;
  winner?: 'LANDLORD' | 'TENANT';
  winnerChoiceDueAt?: string | null;
  refundPaymentId?: string;
  winnerChoice?: 'TERMINATE' | 'CONTINUE_LEASE';
  handoverAt?: string;
  needsElectricityStart?: boolean;
  needsWaterStart?: boolean;
};

const endpoint = (id: string) => `/api/v1/contracts/${encodeURIComponent(id)}/management`;
export const contractManagementService = {
  async get(id: string) {
    return (await axiosClient.get<ApiResponse<Management>>(endpoint(id))).data.result;
  },
  async act(
    id: string,
    action: ManagementAction,
    body: { revision: number; complaintId?: string; electricityStart?: number; waterStart?: number }
  ) {
    return (await axiosClient.post<ApiResponse<Management>>(`${endpoint(id)}/${action}`, body)).data
      .result;
  },
};

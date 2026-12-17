import { isAxiosError } from 'axios';

import axiosClient from '@/lib/axios-client';
import type { ApiResponse } from '@/types/api';

/** Add a new feature by adding its purpose here and in Core's OtpPurpose. */
export type OtpPurpose = 'VIEW_SENSITIVE_INFO';

export const OTP_GRANT_HEADER = 'X-Otp-Grant';
const CODE_DENIED = 2607;
const COOLDOWN = 2602;

const grants = new Map<OtpPurpose, { value: string; expiresAt: number }>();

/** Live grant for this purpose, or null once it has expired (the server enforces the same 5 minutes). */
export function getOtpGrant(purpose: OtpPurpose) {
  const grant = grants.get(purpose);
  if (!grant || grant.expiresAt <= Date.now()) {
    grants.delete(purpose);
    return null;
  }
  return grant.value;
}

export function clearOtpGrant(purpose: OtpPurpose) {
  grants.delete(purpose);
}

export async function requestOtpCode(purpose: OtpPurpose) {
  const response = await axiosClient.post<
    ApiResponse<{ maskedEmail: string; resendAfterSeconds: number }>
  >('/api/v1/users/me/otp/request', { purpose });
  return response.data.result!;
}

export async function verifyOtpCode(purpose: OtpPurpose, code: string) {
  const response = await axiosClient.post<ApiResponse<{ grant: string; expiresInSeconds: number }>>(
    '/api/v1/users/me/otp/verify',
    { purpose, code }
  );
  const { grant, expiresInSeconds } = response.data.result!;
  // Drop the local copy a little early so we never send a grant the server already expired.
  grants.set(purpose, { value: grant, expiresAt: Date.now() + (expiresInSeconds - 10) * 1000 });
  return grant;
}

const apiCode = (error: unknown) =>
  isAxiosError<{ code?: number }>(error) ? error.response?.data?.code : undefined;

/** The server refused because the grant is missing or expired. */
export const isOtpRequired = (error: unknown) => apiCode(error) === CODE_DENIED;
/** A code was already sent less than a minute ago. */
export const isOtpCooldown = (error: unknown) => apiCode(error) === COOLDOWN;

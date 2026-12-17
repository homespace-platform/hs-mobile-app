import { useCallback, useRef, useState } from 'react';

import OtpVerifyModal from '@/components/otp/OtpVerifyModal';
import { clearOtpGrant, getOtpGrant, isOtpRequired, type OtpPurpose } from '@/services/otpApi';

/**
 * `withGrant(run)` calls `run(grant)` with a live OTP grant, asking for a code first when there is none.
 * If the server says the grant expired, it asks once more and retries. Resolves to null when the user cancels.
 * Render `dialog` somewhere in the screen.
 */
export function useOtpGate(purpose: OtpPurpose = 'VIEW_SENSITIVE_INFO') {
  const [open, setOpen] = useState(false);
  const pending = useRef<((grant: string | null) => void) | null>(null);

  const ensureGrant = useCallback((): Promise<string | null> => {
    const existing = getOtpGrant(purpose);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve) => {
      pending.current = resolve;
      setOpen(true);
    });
  }, [purpose]);

  const finish = useCallback((grant: string | null) => {
    setOpen(false);
    pending.current?.(grant);
    pending.current = null;
  }, []);

  const withGrant = useCallback(
    async <T,>(run: (grant: string) => Promise<T>): Promise<T | null> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const grant = await ensureGrant();
        if (!grant) return null;
        try {
          return await run(grant);
        } catch (error) {
          if (!isOtpRequired(error) || attempt === 1) throw error;
          clearOtpGrant(purpose);
        }
      }
      return null;
    },
    [ensureGrant, purpose]
  );

  const dialog = open ? (
    <OtpVerifyModal purpose={purpose} onVerified={finish} onClose={() => finish(null)} />
  ) : null;

  return { withGrant, dialog };
}

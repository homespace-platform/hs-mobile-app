import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { apiError } from '@/lib/api-error';
import { isOtpCooldown, requestOtpCode, verifyOtpCode, type OtpPurpose } from '@/services/otpApi';

/** Reusable email-OTP prompt: sends the code on open, checks it, and hands back a short-lived grant. */
export default function OtpVerifyModal({
  purpose,
  title = 'Xác thực để xem thông tin',
  onVerified,
  onClose,
}: {
  purpose: OtpPurpose;
  title?: string;
  onVerified: (grant: string) => void;
  onClose: () => void;
}) {
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const started = useRef(false);

  const send = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const result = await requestOtpCode(purpose);
      setMaskedEmail(result.maskedEmail);
      setCooldown(result.resendAfterSeconds);
    } catch (cause) {
      // A code went out under a minute ago: let the user type it instead of blocking them.
      if (isOtpCooldown(cause)) setCooldown(60);
      else setError(apiError(cause));
    } finally {
      setSending(false);
    }
  }, [purpose]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send();
  }, [send]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function submit() {
    if (code.length !== 6 || checking) return;
    setChecking(true);
    setError(null);
    try {
      onVerified(await verifyOtpCode(purpose, code));
    } catch (cause) {
      setError(apiError(cause));
      setCode('');
    } finally {
      setChecking(false);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 items-center justify-center bg-overlay/65 px-5">
        <View className="w-full max-w-sm gap-4 rounded-2xl border border-border bg-surface p-5">
          <Text className="text-base font-bold text-foreground">{title}</Text>
          <Text className="text-sm text-muted-foreground">
            {sending && !maskedEmail
              ? 'Đang gửi mã xác thực...'
              : maskedEmail
                ? `Mã gồm 6 số đã được gửi tới ${maskedEmail}. Mã có hiệu lực trong 5 phút.`
                : 'Nhập mã 6 số đã được gửi tới email của bạn.'}
          </Text>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            placeholder="••••••"
            accessibilityLabel="Mã xác thực 6 số"
            className="rounded-xl border border-border bg-background px-3 py-3 text-center text-2xl font-bold tracking-[8px] text-foreground"
          />
          {error ? <Text className="text-xs text-danger">{error}</Text> : null}
          <Pressable
            onPress={() => void submit()}
            disabled={code.length !== 6 || checking}
            accessibilityRole="button"
            className={`h-11 items-center justify-center rounded-xl bg-brand ${code.length !== 6 || checking ? 'opacity-50' : ''}`}>
            {checking ? (
              <ActivityIndicator size="small" className="text-on-brand" />
            ) : (
              <Text className="text-sm font-semibold text-on-brand">Xác nhận</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => void send()}
            disabled={sending || cooldown > 0}
            accessibilityRole="button"
            className="items-center py-1">
            <Text
              className={`text-xs font-medium ${sending || cooldown > 0 ? 'text-muted-foreground' : 'text-brand'}`}>
              {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
            </Text>
          </Pressable>
          <Pressable onPress={onClose} accessibilityRole="button" className="items-center py-1">
            <Text className="text-xs text-muted-foreground">Để sau</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

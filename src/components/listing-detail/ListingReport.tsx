import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import Icon from '@/components/Icon';
import { Button } from '@/components/Screen';
import { apiError } from '@/lib/api-error';
import { PERMISSIONS } from '@/lib/permissions';
import { useFeatureGate } from '@/lib/use-feature-gate';
import { reportListing } from '@/services/listingApi';

export default function ListingReport({ listingId }: { listingId: string }) {
  const gate = useFeatureGate(PERMISSIONS.COMPLAINT_CREATE);
  const showDialog = useDialog();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    if (busy || !reason.trim() || !gate.guard()) return;
    setBusy(true);
    try {
      await reportListing(listingId, reason.trim());
      setSent(true);
      showDialog('Đã gửi báo cáo', 'Quản trị viên sẽ xem xét tin đăng này.');
    } catch (error) {
      showDialog('Chưa gửi được báo cáo', apiError(error), undefined, 'warning');
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <Text className="mt-3 text-right text-sm text-secondary">Đã gửi báo cáo</Text>;
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        className="min-h-12 flex-row items-center gap-2 self-end px-2"
        onPress={() => { if (gate.guard()) setOpen(true); }}>
        <Icon name="flag-outline" size={16} className="text-secondary" />
        <Text className="text-sm font-medium text-secondary">Báo cáo tin</Text>
      </Pressable>
    );
  }
  return (
    <View className="mt-3 rounded-2xl border border-border bg-surface p-4">
      <Text className="font-semibold text-foreground">Tin này có vấn đề gì?</Text>
      <TextInput
        accessibilityLabel="Lý do báo cáo"
        className="my-2 min-h-24 rounded-xl border border-border bg-background p-3 text-foreground placeholder:text-subtle"
        placeholder="Ví dụ, giá thực tế khác giá đăng hoặc ảnh không đúng với căn nhà."
        value={reason}
        onChangeText={setReason}
        editable={!busy}
        maxLength={1000}
        multiline
        textAlignVertical="top"
      />
      <Text className="text-xs text-muted-foreground">
        Quản trị viên sẽ xem xét báo cáo. Vui lòng tránh ghi thông tin cá nhân.
      </Text>
      <Button label="Gửi báo cáo" disabled={!reason.trim()} busy={busy} onPress={submit} />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        className="mt-1 min-h-12 items-center justify-center"
        onPress={() => { setOpen(false); setReason(''); }}>
        <Text className="font-medium text-secondary">Hủy</Text>
      </Pressable>
    </View>
  );
}

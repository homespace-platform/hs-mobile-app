import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import FieldFrame, { inputBoxClass, inputTextClass } from '@/components/rental/shared/FieldFrame';
import ActionButton from '@/components/rental/shared/ActionButton';
import ModalShell from '@/components/rental/shared/ModalShell';
import { hasProfileGateNotice } from '@/lib/profile-gate-signal';
import {
  allowedProposalRange,
  formatVnd,
  NEGOTIATION_MESSAGE_MAX,
  parseVnd,
  proposalRangeHint,
  QUICK_PROPOSAL_PERCENTS,
  quickProposal,
  validateProposal,
  type PriceNegotiationResponse,
} from '@/lib/price-negotiation';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import { createNegotiation } from '@/services/priceNegotiationApi';

/** Renter sheet on the listing detail where a proposal is entered (web ProposePriceDialog). */
export default function NegotiateModal({
  listingId,
  price,
  listingTitle,
  onClose,
  onCreated,
}: {
  listingId: string;
  price: number;
  listingTitle?: string;
  onClose: () => void;
  onCreated: (created: PriceNegotiationResponse) => void;
}) {
  const showDialog = useDialog();
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const amount = parseVnd(text);
  const error = touched ? validateProposal(price, amount) : null;

  const submit = async () => {
    setTouched(true);
    if (validateProposal(price, amount) || amount === null || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const created = await createNegotiation({
        listingId,
        proposedAmount: amount,
        message: message.trim() || undefined,
      });
      onCreated(created);
      onClose();
      showDialog('Thành công', 'Đã gửi đề xuất giá tới chủ nhà.', undefined, 'success');
    } catch (err) {
      if (!hasProfileGateNotice(err)) {
        showDialog(
          'Thông báo',
          getApiErrorMessage(err, 'Chưa gửi được đề xuất giá. Vui lòng thử lại.')
        );
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Đề xuất giá thuê"
      icon="cash-outline"
      onClose={onClose}
      closeDisabled={busy}
      footer={
        <>
          <ActionButton label="Quay lại" variant="secondary" disabled={busy} onClick={onClose} />
          <ActionButton
            label={busy ? 'Đang gửi...' : 'Gửi đề xuất'}
            icon="send"
            busy={busy}
            onClick={() => void submit()}
            className="grow"
          />
        </>
      }>
      <View className="gap-4">
        {listingTitle ? (
          <Text numberOfLines={2} className="text-sm text-muted-foreground">
            {listingTitle}
          </Text>
        ) : null}
        <View className="flex-row justify-between gap-3 rounded-xl border border-border bg-muted p-3">
          <Text className="text-sm text-muted-foreground">Giá hiện tại</Text>
          <Text className="text-sm font-bold text-foreground">{formatVnd(price)}/tháng</Text>
        </View>
        <View accessibilityLabel="Đề xuất nhanh" className="flex-row gap-2">
          {QUICK_PROPOSAL_PERCENTS.map((percent) => {
            const value = quickProposal(price, percent);
            if (value === null) return null;
            const selected = amount === value;
            return (
              <Pressable
                key={percent}
                onPress={() => {
                  setText(String(value));
                  setTouched(true);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityHint={`Đề xuất ${formatVnd(value)}`}
                className={`min-h-11 flex-1 items-center justify-center rounded-full border px-3 active:opacity-80 ${selected ? 'border-brand bg-brand' : 'border-border bg-surface'}`}>
                <Text
                  className={`text-sm font-semibold ${selected ? 'text-on-brand' : 'text-foreground'}`}>
                  −{percent}%
                </Text>
              </Pressable>
            );
          })}
        </View>
        <FieldFrame
          label="Giá bạn đề xuất (mỗi tháng)"
          error={error}
          hint={allowedProposalRange(price) ? proposalRangeHint(price) : undefined}>
          <View className={inputBoxClass(Boolean(error))}>
            <TextInput
              value={amount === null ? '' : formatVnd(amount).replace(' ₫', '')}
              onChangeText={setText}
              onBlur={() => setTouched(true)}
              keyboardType="number-pad"
              accessibilityLabel="Giá bạn đề xuất"
              className={inputTextClass()}
            />
            <Text className="text-xs text-muted-foreground">₫</Text>
          </View>
        </FieldFrame>
        <FieldFrame
          label="Lời nhắn cho chủ nhà (không bắt buộc)"
          hint={`${message.length}/${NEGOTIATION_MESSAGE_MAX}`}>
          <View className={`${inputBoxClass(false)} items-start`}>
            <TextInput
              value={message}
              onChangeText={setMessage}
              maxLength={NEGOTIATION_MESSAGE_MAX}
              multiline
              accessibilityLabel="Lời nhắn cho chủ nhà"
              placeholder="VD: Mình thuê dài hạn, thanh toán đúng hạn..."
              className={`${inputTextClass()} min-h-20`}
              textAlignVertical="top"
            />
          </View>
        </FieldFrame>
        <Text className="text-xs leading-5 text-muted-foreground">
          Chủ nhà có 72 giờ để trả lời. Mỗi tin bạn chỉ có một đề xuất đang chờ.
        </Text>
      </View>
    </ModalShell>
  );
}

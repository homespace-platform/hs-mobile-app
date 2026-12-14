import { useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { ChoiceButton } from '@/components/rental/onboarding/common';
import ActionButton from '@/components/rental/shared/ActionButton';
import { useActionDialog } from '@/components/rental/shared/ActionDialog';
import DateField from '@/components/rental/shared/DateField';
import EvidencePicker from '@/components/rental/shared/EvidencePicker';
import { useDiscardDroppedFiles } from '@/components/rental/shared/useDiscardDroppedFiles';
import { currencyVnd, vnDateKey, vnDateTime } from '@/lib/rental/format';
import { withFileLease } from '@/services/rental/cache';
import payments from '@/services/rental/payment-request.service';
import storage from '@/services/rental/storage.service';
import type { PaymentRequest, RentalPaymentMethod } from '@/types/rental/payment-request.type';

import { Checkbox, LineInput, useAlive } from './common';
import {
  assertManualPayment,
  assertProofRecorded,
  bindProof,
  manualPaymentAction,
  paymentInstant,
  PAYMENT_CHANGED,
  PROOF_MAX_BYTES,
  proofFor,
  reviewStamp,
  type BoundProof,
} from './logic';

export type RecordPayment = (task: () => Promise<PaymentRequest>) => void;
type Props = {
  payment: PaymentRequest;
  busy: boolean;
  onRecord: RecordPayment;
  onToggle?: (isOpen: boolean) => void;
  children?: ReactNode;
};

export function PaymentMethodSummary({ payment }: { payment: PaymentRequest }) {
  if (
    !payment.paymentMethod ||
    !['TRANSFER_REPORTED', 'CONFIRMED', 'REJECTED'].includes(payment.status)
  )
    return null;
  return (
    <Text className="text-sm font-semibold text-foreground">
      {payment.paymentMethod === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}
      {payment.handedAt ? ` · ${vnDateTime(payment.handedAt)}` : ''}
      {payment.note ? `\nGhi chú: ${payment.note}` : ''}
    </Text>
  );
}

/** The parent owns the lock and refresh shared with its transfer, confirm and reject actions. */
export default function ManualPayment(props: Props) {
  const { payment, children } = props;
  if (payment.paymentBlocked)
    return (
      <Text accessibilityRole="alert" className="text-sm text-warning">
        Khoản này đang được xử lý khiếu nại. Tạm dừng thanh toán và xác nhận. Bạn vẫn có thể xem
        chứng từ và bổ sung thông tin trong mục Khiếu nại.
      </Text>
    );
  const action = manualPaymentAction(payment);
  if (!action)
    return payment.paymentMethod === 'CASH' && payment.status !== 'REJECTED' ? null : children;
  return (
    <RecordForm
      {...props}
      key={[reviewStamp(payment), payment.rejectedAt, action].join('|')}
      direct={action === 'confirm'}
    />
  );
}

function RecordForm({
  payment,
  busy,
  direct,
  onRecord,
  children,
  onToggle,
}: Props & { direct: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = (show: boolean) => {
    setOpen(show);
    onToggle?.(show);
  };
  const [method, setMethod] = useState<RentalPaymentMethod>('CASH');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<BoundProof>();
  const [picking, setPicking] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [day, setDay] = useState(() => vnDateKey(new Date()));
  const [clock, setClock] = useState('');
  const [done, setDone] = useState(false);
  const asking = useRef(false);
  const alive = useAlive();
  const { confirm } = useActionDialog();
  useDiscardDroppedFiles([proof?.file]);
  const file = proofFor(proof, payment);
  const off = busy || picking;
  const amount = currencyVnd(payment.totalAmount);
  const counterparty =
    payment.direction === 'LANDLORD_TO_TENANT'
      ? direct
        ? 'chủ nhà'
        : 'người thuê'
      : direct
        ? 'người thuê'
        : 'chủ nhà';
  const methodText = method === 'CASH' ? 'tiền mặt' : 'chuyển khoản';
  const at = earlier ? paymentInstant(day, clock) : null;
  const invalidTime = earlier && !at;
  const invalidFile = !!proof && !file;

  async function submit() {
    if (off || asking.current || invalidTime || invalidFile || done) return;
    asking.current = true;
    try {
      const handedAt = at ?? new Date().toISOString();
      const ok = await confirm({
        title: direct ? 'Xác nhận đã nhận đủ tiền?' : 'Bạn đã giao đủ tiền mặt?',
        description: `${amount} · ${methodText} · ${vnDateTime(handedAt)}. ${file ? 'Có tệp đính kèm.' : 'Không có tệp đính kèm.'} ${
          direct
            ? 'Chỉ xác nhận khi bạn thực nhận đủ tiền. Khoản này sẽ hoàn tất ngay, bên trả không cần báo lại.'
            : file ? 'Chỉ báo khi đã giao tiền. Bên nhận sẽ kiểm tra và xác nhận.' : 'Chỉ báo khi đã giao tiền. Bên nhận cần xác nhận thủ công.'
        }`,
        confirmLabel: direct ? 'Đã nhận đủ' : 'Tôi đã giao đủ',
        tone: 'warning',
      });
      if (!ok || !alive()) return;
      onRecord(async () => {
        const current = await payments.getPaymentRequest(payment.id);
        assertManualPayment(payment, current);
        if (!alive()) throw new Error(PAYMENT_CHANGED);
        const proofStorageId = file
          ? await withFileLease([file.uri], () => storage.uploadPaymentProof(file, payment.id))
          : undefined;
        if (!alive()) throw new Error(PAYMENT_CHANGED);
        const body = {
          expectedAmount: payment.totalAmount,
          handedAt,
          note: note.trim() || undefined,
          proofStorageId,
        };
        const result = direct
          ? await payments.confirmDirect(payment.id, { ...body, paymentMethod: method })
          : await payments.reportCash(payment.id, body);
        if (alive()) setDone(true);
        if (
          result.id !== payment.id ||
          result.paymentMethod !== method ||
          result.status !== (direct ? 'CONFIRMED' : 'TRANSFER_REPORTED')
        )
          throw new Error(PAYMENT_CHANGED);
        if (proofStorageId) assertProofRecorded(result, proofStorageId);
        return result;
      });
    } finally {
      asking.current = false;
    }
  }

  if (done)
    return (
      <Text className="text-sm text-muted-foreground">Đã gửi. Hãy làm mới để xem trạng thái.</Text>
    );
  if (!open)
    return (
      <>
        <ActionButton
          label={direct ? 'Tôi đã nhận đủ tiền' : 'Thanh toán tiền mặt'}
          variant="secondary"
          icon={direct ? 'checkmark-circle-outline' : 'cash-outline'}
          disabled={off}
          onClick={() => toggle(true)}
        />
        {children}
      </>
    );
  return (
    <View className="gap-3 rounded-xl border border-border bg-surface p-3">
      <Text className="text-base font-bold text-foreground">
        {direct ? `Nhận từ ${counterparty}` : `Giao tiền mặt cho ${counterparty}`} · {amount}
      </Text>
      {direct ? (
        <View className="flex-row gap-2">
          {(['CASH', 'BANK_TRANSFER'] as const).map((value) => (
            <View key={value} className="flex-1">
              <ChoiceButton
                selected={value === method}
                disabled={off}
                label={value === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}
                onPress={() => setMethod(value)}
              />
            </View>
          ))}
        </View>
      ) : null}
      <Text className="rounded-xl bg-primary-soft p-3 text-sm leading-5 text-foreground">
        {direct
          ? 'Hãy kiểm đếm tiền mặt hoặc kiểm tra tiền đã vào tài khoản của bạn. Đừng chỉ dựa vào ảnh giao dịch. Khi bạn xác nhận, bên trả không cần báo lại.'
          : 'HomeSpace không giữ tiền. Hãy gặp đúng người nhận ở nơi an toàn và cùng kiểm đếm tiền. Giữ biên nhận hoặc chỉ chụp ảnh, quay video khi cả hai đồng ý. Nếu thiếu bằng chứng, bên nhận cần xác nhận thủ công.'}
      </Text>
      <Checkbox
        checked={earlier}
        disabled={off}
        onChange={setEarlier}
        label="Ghi lại thời điểm giao nhận trước đó"
      />
      {earlier ? (
        <>
          <DateField
            label="Ngày giao nhận"
            value={day}
            onChange={setDay}
            max={vnDateKey(new Date())}
            disabled={off}
          />
          <LineInput
            accessibilityLabel="Giờ giao nhận (giờ Việt Nam)"
            value={clock}
            maxLength={5}
            disabled={off}
            keyboardType="number-pad"
            placeholder="Giờ Việt Nam, ví dụ 14:30"
            onChangeText={(value) => {
              const digits = value.replace(/\D/g, '').slice(0, 4);
              setClock(digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits);
            }}
          />
          {invalidTime ? (
            <Text className="text-sm text-danger">Nhập giờ hợp lệ, không sau hiện tại.</Text>
          ) : null}
        </>
      ) : null}
      <EvidencePicker
        label="Bằng chứng (không bắt buộc)"
        value={file ? [file] : []}
        onChange={(files) => setProof(bindProof(files[0], payment))}
        onError={() => setProof(undefined)}
        messages="Chọn ảnh, PDF hoặc video MP4 tối đa 15 MB."
        types={['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4']}
        maxBytes={PROOF_MAX_BYTES}
        onPickingChange={setPicking}
        disabled={busy}
        camera
        documentLabel="Chọn PDF hoặc MP4 (tối đa 15 MB)"
        error={invalidFile ? 'Thông tin đã thay đổi. Hãy chọn lại tệp.' : null}
      />
      <LineInput
        accessibilityLabel="Ghi chú"
        disabled={off}
        maxLength={500}
        placeholder="Ghi chú (không bắt buộc)"
        value={note}
        onChangeText={setNote}
      />
      <ActionButton
        label={direct ? 'Xác nhận đã nhận đủ' : 'Báo đã giao tiền mặt'}
        onClick={() => void submit()}
        disabled={off || invalidFile || invalidTime}
      />
      <ActionButton
        label={direct ? 'Hủy' : 'Quay lại chuyển khoản'}
        variant="secondary"
        disabled={off}
        onClick={() => toggle(false)}
      />
    </View>
  );
}

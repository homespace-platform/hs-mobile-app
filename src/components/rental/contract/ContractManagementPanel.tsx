import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { LineInput, LinkButton, useAlive, useToast } from '@/components/rental/billing/common';
import Accordion from '@/components/rental/shared/Accordion';
import ActionButton from '@/components/rental/shared/ActionButton';
import { useActionDialog } from '@/components/rental/shared/ActionDialog';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import { vnDateTime } from '@/lib/rental/format';
import type { RentalNavigate } from '@/lib/rental-nav/routes';
import { useVisiblePoll } from '@/lib/rental-sync/hooks';
import {
  contractManagementService as contractManagement,
  type Management,
  type ManagementAction,
} from '@/services/rental/contract-management.service';
import {
  actionLabels,
  choosesOutcome,
  managementBody,
  managementMessage,
  managementTitles,
  resumeMessage,
  resumes,
} from './managementLogic';

type Props = {
  contractId: string;
  isLandlord: boolean;
  syncTick: number;
  onUpdated: () => Promise<void>;
  onNavigate: RentalNavigate;
};

export default function ContractManagementPanel({
  contractId,
  isLandlord,
  syncTick,
  onUpdated,
  onNavigate,
}: Props) {
  const [state, setState] = useState<Management>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [electricity, setElectricity] = useState('');
  const [water, setWater] = useState('');
  const lock = useRef(false);
  const generation = useRef(0);
  const alive = useAlive();
  const toast = useToast();
  const { confirm } = useActionDialog();
  const refresh = useCallback(async () => {
    if (lock.current) return;
    const seq = ++generation.current;
    try {
      const current = await contractManagement.get(contractId);
      if (!alive() || seq !== generation.current) return;
      setState(current);
      setError('');
    } catch (cause) {
      if (alive() && seq === generation.current)
        setError(getApiErrorMessage(cause, 'Chưa tải được trạng thái quản lý hợp đồng.'));
    }
  }, [alive, contractId]);
  useEffect(() => {
    void refresh();
  }, [refresh, syncTick]);
  useVisiblePoll(refresh, 60000);
  useEffect(() => {
    setElectricity('');
    setWater('');
  }, [state?.revision]);

  if (error)
    return (
      <View className="gap-1">
        <Text className="text-sm text-warning">{error}</Text>
        <LinkButton label="Tải lại trạng thái quản lý" onPress={() => void refresh()} />
      </View>
    );
  if (!state) return null;
  const actions = state.actions.filter((action) =>
    Object.prototype.hasOwnProperty.call(actionLabels, action)
  );
  if (
    !actions.length &&
    !state.refundPaymentId &&
    !state.winner &&
    !state.winnerChoice &&
    state.status === 'MANAGED' &&
    !state.warningAt &&
    !state.effectiveOn &&
    !state.respondBy
  )
    return null;
  const attention =
    state.status !== 'MANAGED' ||
    !!state.warningAt ||
    !!state.respondBy ||
    !!state.refundPaymentId ||
    (!!state.winner && !state.winnerChoice) ||
    !!state.effectiveOn ||
    actions.some((a) => choosesOutcome(a) || a === 'HANDOVER');
  const resume = actions.some(resumes);
  const needsMeter = resume && isLandlord && (state.needsElectricityStart || state.needsWaterStart);
  const payload = (action: ManagementAction) =>
    managementBody(state, action, isLandlord, electricity, water);
  async function perform(action: ManagementAction) {
    if (!state || lock.current) return;
    const body = payload(action);
    if (!body) return;
    lock.current = true;
    ++generation.current;
    setBusy(true);
    let failed = false;
    try {
      const ok = await confirm({
        title: actionLabels[action] + '?',
        description: managementMessage(action, state.winner),
        confirmLabel: action === 'TERMINATE' ? 'Chấm dứt ngay' : 'Xác nhận',
        tone: action === 'TERMINATE' ? 'danger' : 'warning',
      });
      if (!ok || !alive()) return;
      const next = await contractManagement.act(contractId, action, body);
      if (!alive()) return;
      setState(next);
      toast.success('Đã ghi nhận lựa chọn của bạn.');
      await onUpdated();
    } catch (cause) {
      failed = true;
      if (alive())
        toast.error(
          getApiErrorMessage(cause, 'Hãy kiểm tra trạng thái mới nhất trước khi thử lại.')
        );
    } finally {
      lock.current = false;
      if (alive()) {
        setBusy(false);
        if (failed) void refresh();
      }
    }
  }
  return (
    <Accordion
      title={managementTitles[state.status]}
      defaultOpen={attention}
      key={String(attention)}>
      <View className="gap-3">
        {state.status === 'PAUSED_INACTIVITY' ? (
          <Text className="text-sm text-warning">
            Đã dừng phát hành hóa đơn, phí mới và nhắc nợ. Hợp đồng, phòng và số dư được giữ nguyên.
          </Text>
        ) : null}
        {state.status === 'EXTERNAL_MANAGEMENT' ? (
          <Text className="text-sm text-foreground">
            Hai bên tự quản lý ngoài HomeSpace. Hợp đồng và các khoản đã phát sinh được giữ nguyên.
          </Text>
        ) : null}
        {state.warningAt ? (
          <Text className="text-sm text-warning">
            Cảnh báo từ {vnDateTime(state.warningAt)}. Sau 7 ngày không có hoạt động, hệ thống sẽ
            tạm dừng phát hành hóa đơn, phí mới và nhắc nợ.
          </Text>
        ) : null}
        {state.winner ? (
          <Text className="text-sm font-semibold text-foreground">
            Kết luận khiếu nại có lợi cho {state.winner === 'LANDLORD' ? 'chủ nhà' : 'người thuê'}.
          </Text>
        ) : null}
        {state.winner && !state.winnerChoice ? (
          <Text className="text-sm text-foreground">
            {actions.some(choosesOutcome) ? 'Bạn' : state.winner === 'LANDLORD' ? 'Chủ nhà' : 'Người thuê'} có thể tiếp tục hoặc chấm dứt hợp đồng
            {state.winnerChoiceDueAt ? ` trước ${vnDateTime(state.winnerChoiceDueAt)}` : ''}.
            Sau 7 ngày chưa có lựa chọn, hợp đồng tiếp tục.
          </Text>
        ) : null}
        {state.winnerChoice ? (
          <Text className="text-sm text-foreground">
            {state.winnerChoice === 'CONTINUE_LEASE'
              ? 'Hợp đồng tiếp tục theo thời hạn đã ký.'
              : 'Đã chấm dứt theo kết quả khiếu nại.'}
          </Text>
        ) : null}
        {state.handoverAt ? (
          <Text className="text-sm text-muted-foreground">
            Đã nhận lại nhà lúc {vnDateTime(state.handoverAt)}.
          </Text>
        ) : null}
        {state.respondBy ? (
          <Text className="text-sm text-muted-foreground">
            {state.respondBy ? `Phản hồi trước ${vnDateTime(state.respondBy)}. ` : ''}Nếu bên kia
            không phản hồi, bạn có thể nhờ quản trị viên hỗ trợ qua Khiếu nại.
          </Text>
        ) : null}
        {state.effectiveOn ? (
          <Text className="text-sm text-primary">
            Áp dụng từ {state.effectiveOn.split('-').reverse().join('/')}
          </Text>
        ) : null}
        {actions.some((a) => a === 'REQUEST_STOP' || a === 'APPROVE_STOP') ? (
          <Text className="text-sm text-muted-foreground">{managementMessage('REQUEST_STOP')}</Text>
        ) : null}
        {resume ? <Text className="text-sm text-muted-foreground">{resumeMessage}</Text> : null}
        {needsMeter ? (
          <View className="gap-2">
            <Text className="text-sm text-foreground">
              Nhập chỉ số từ 0 trở lên, tối đa 12 chữ số phần nguyên và 3 chữ số thập phân.
            </Text>
            {state.needsElectricityStart ? (
              <LineInput
                value={electricity}
                disabled={busy}
                keyboardType="decimal-pad"
                placeholder="Chỉ số điện (kWh)"
                accessibilityLabel="Chỉ số điện đầu kỳ"
                onChangeText={setElectricity}
              />
            ) : null}
            {state.needsWaterStart ? (
              <LineInput
                value={water}
                disabled={busy}
                keyboardType="decimal-pad"
                placeholder="Chỉ số nước (m³)"
                accessibilityLabel="Chỉ số nước đầu kỳ"
                onChangeText={setWater}
              />
            ) : null}
          </View>
        ) : null}
        {actions.map((action) => (
          <ActionButton
            key={action}
            label={actionLabels[action]}
            variant={action === 'TERMINATE' ? 'danger' : 'secondary'}
            disabled={busy || !payload(action)}
            onClick={() => void perform(action)}
          />
        ))}
        {state.refundPaymentId ? (
          <ActionButton
            label="Xem khoản hoàn cọc"
            disabled={busy}
            onClick={() =>
              onNavigate({
                screen: 'payment-lookup',
                paymentId: state.refundPaymentId!,
                actHere: true,
              })
            }
          />
        ) : null}
        <LinkButton label="Làm mới trạng thái quản lý" onPress={() => void refresh()} />
      </View>
    </Accordion>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import ActionButton from '@/components/rental/shared/ActionButton';
import { useActionDialog } from '@/components/rental/shared/ActionDialog';
import Badge from '@/components/rental/shared/Badge';
import {
  acceptConfirmText,
  formatVnd,
  negotiationStatusLabel,
  savingVsCurrent,
  timeLeftText,
  type PriceNegotiationResponse,
} from '@/lib/price-negotiation';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import {
  acceptNegotiation,
  cancelNegotiation,
  listMyNegotiations,
  listOwnerNegotiations,
  rejectNegotiation,
} from '@/services/priceNegotiationApi';

type Item = PriceNegotiationResponse;

/** Web PriceNegotiationSection: "Đề xuất giá" block under the rental requests (RECEIVED = landlord). */
export default function NegotiationList({ mode }: { mode: 'RECEIVED' | 'SENT' }) {
  const landlord = mode === 'RECEIVED';
  const showDialog = useDialog();
  const { confirm, askReason } = useActionDialog();
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = landlord
        ? await listOwnerNegotiations(page, 'PENDING')
        : await listMyNegotiations(page);
      setItems(res.result ?? []);
      setTotalPages(Math.max(1, res.totalPages ?? 1));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [landlord, page]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(item: Item, task: () => Promise<unknown>, success: string, fallback: string) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      await task();
      showDialog('Thành công', success, undefined, 'success');
    } catch (error) {
      showDialog('Thông báo', getApiErrorMessage(error, fallback));
    } finally {
      setBusyId(null);
      await load();
    }
  }

  const accept = async (item: Item) => {
    const ok = await confirm({
      title: 'Chấp nhận đề xuất giá',
      confirmLabel: 'Xác nhận',
      cancelLabel: 'Hủy',
      description: acceptConfirmText(item.proposedAmount),
    });
    if (ok) {
      await act(
        item,
        () => acceptNegotiation(item.id),
        'Đã chấp nhận đề xuất và cập nhật giá tin.',
        'Chưa chấp nhận được đề xuất. Vui lòng thử lại.'
      );
    }
  };
  const reject = async (item: Item) => {
    const reason = await askReason({
      title: 'Từ chối đề xuất giá',
      minLength: 0,
      maxLength: 300,
      label: 'Lý do từ chối (không bắt buộc)',
      tone: 'danger',
      confirmLabel: 'Từ chối',
      description: `Từ chối đề xuất ${formatVnd(item.proposedAmount)} của ${item.renterName || 'khách thuê'}.`,
    });
    if (reason !== null) {
      await act(
        item,
        () => rejectNegotiation(item.id, reason || undefined),
        'Đã từ chối đề xuất.',
        'Chưa từ chối được đề xuất. Vui lòng thử lại.'
      );
    }
  };
  const cancel = async (item: Item) => {
    const ok = await confirm({
      title: 'Hủy đề xuất giá?',
      tone: 'danger',
      confirmLabel: 'Hủy đề xuất',
      cancelLabel: 'Giữ đề xuất',
      description: 'Chủ nhà sẽ không còn thấy đề xuất này nữa.',
    });
    if (ok) {
      await act(
        item,
        () => cancelNegotiation(item.id),
        'Đã hủy đề xuất giá.',
        'Chưa hủy được đề xuất. Vui lòng thử lại.'
      );
    }
  };

  const card = (item: Item) => {
    const saving = savingVsCurrent(item.currentListingPrice, item.proposedAmount);
    const pending = item.status === 'PENDING';
    const left = timeLeftText(item.respondBy, Date.now());
    return (
      <View key={item.id} className="gap-2 rounded-xl border border-border bg-surface p-4">
        <Text className="text-sm font-semibold text-foreground">
          {landlord ? item.renterName || 'Khách thuê' : item.listingTitle}
        </Text>
        <Text className="text-sm text-muted-foreground">
          Đề xuất{' '}
          <Text className="font-bold text-foreground">{formatVnd(item.proposedAmount)}</Text>
          /tháng · giá tin hiện tại {formatVnd(item.currentListingPrice)}
          {saving.amount > 0 ? ` (thấp hơn ${formatVnd(saving.amount)}, ${saving.percent}%)` : ''}
        </Text>
        <Badge tone={pending ? 'warning' : 'neutral'}>{negotiationStatusLabel(item.status)}</Badge>
        {item.message ? (
          <Text className="rounded-lg bg-muted p-2.5 text-sm text-foreground">{item.message}</Text>
        ) : null}
        {item.rejectReason && !pending ? (
          <Text className="text-sm text-muted-foreground">Lý do: {item.rejectReason}</Text>
        ) : null}
        {pending && left ? (
          <Text className="text-xs text-muted-foreground">{left} để trả lời</Text>
        ) : null}
        {pending ? (
          <View className="flex-row justify-end gap-2 pt-1">
            {landlord ? (
              <>
                <ActionButton
                  label="Từ chối"
                  variant="secondary"
                  disabled={busyId !== null}
                  onClick={() => void reject(item)}
                  className="flex-1"
                />
                <ActionButton
                  label="Chấp nhận"
                  disabled={busyId !== null}
                  busy={busyId === item.id}
                  onClick={() => void accept(item)}
                  className="flex-1"
                />
              </>
            ) : (
              <ActionButton
                label="Hủy đề xuất"
                variant="secondary"
                disabled={busyId !== null}
                busy={busyId === item.id}
                onClick={() => void cancel(item)}
                className="grow"
              />
            )}
          </View>
        ) : null}
      </View>
    );
  };

  // Landlord view groups proposals by listing; items arrive newest first.
  const groups = landlord
    ? [
        ...items
          .reduce(
            (map, item) => map.set(item.listingId, [...(map.get(item.listingId) ?? []), item]),
            new Map<string, Item[]>()
          )
          .values(),
      ]
    : [items];

  return (
    <View className="gap-3 border-t border-border pt-6">
      <Text accessibilityRole="header" className="text-lg font-bold text-foreground">
        {landlord ? 'Đề xuất giá từ khách' : 'Đề xuất giá tôi đã gửi'}
      </Text>
      {loading ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Đang tải đề xuất giá"
          className="h-24 rounded-xl border border-border bg-muted"
        />
      ) : failed ? (
        <View accessibilityRole="alert" className="flex-row flex-wrap items-center gap-2">
          <Text className="text-sm text-muted-foreground">Chưa tải được đề xuất giá.</Text>
          <ActionButton label="Thử lại" variant="secondary" onClick={() => void load()} />
        </View>
      ) : items.length === 0 ? (
        <Text className="rounded-xl border border-dashed border-border bg-muted p-6 text-center text-sm text-muted-foreground">
          {landlord
            ? 'Chưa có đề xuất giá nào đang chờ bạn trả lời.'
            : 'Bạn chưa gửi đề xuất giá nào.'}
        </Text>
      ) : (
        <View className="gap-4">
          {groups.map((group) => (
            <View key={group[0].listingId} className="gap-2">
              {landlord ? (
                <Text className="text-sm font-semibold text-muted-foreground">
                  {group[0].listingTitle}
                </Text>
              ) : null}
              {group.map(card)}
            </View>
          ))}
          {totalPages > 1 ? (
            <View
              accessibilityLabel="Phân trang đề xuất giá"
              className="flex-row items-center justify-center gap-3">
              <ActionButton
                label="Trước"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              />
              <Text className="text-sm font-semibold text-foreground">
                Trang {page} / {totalPages}
              </Text>
              <ActionButton
                label="Sau"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

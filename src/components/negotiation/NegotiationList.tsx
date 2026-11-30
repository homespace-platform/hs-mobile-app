import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import Avatar from '@/components/Avatar';
import Icon from '@/components/Icon';
import ActionButton from '@/components/rental/shared/ActionButton';
import { useActionDialog } from '@/components/rental/shared/ActionDialog';
import Badge from '@/components/rental/shared/Badge';
import ModalShell from '@/components/rental/shared/ModalShell';
import {
  acceptConfirmLines,
  formatDeadline,
  formatMillion,
  formatVnd,
  initials,
  NEGOTIATION_TABS,
  priceDelta,
  statusesForTab,
  statusPill,
  tabForStatus,
  type NegotiationTab,
  type PriceNegotiationResponse,
} from '@/lib/price-negotiation';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import {
  acceptNegotiation,
  cancelNegotiation,
  countOwnerPendingForListing,
  getNegotiation,
  listMyNegotiations,
  listOwnerNegotiations,
  rejectNegotiation,
} from '@/services/priceNegotiationApi';

type Item = PriceNegotiationResponse;

function Thumbnail({ uri }: { uri?: string | null }) {
  const [failed, setFailed] = useState(false);
  return uri && !failed ? (
    <Image
      source={{ uri }}
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
      className="h-12 w-12 rounded-lg bg-muted"
    />
  ) : (
    <View className="h-12 w-12 items-center justify-center rounded-lg bg-muted">
      <Icon name="home-outline" size={20} className="text-muted-foreground" />
    </View>
  );
}

/** Accept dialog body: counts the listing's other pending proposals when it opens; generic line while loading or on failure. */
function AcceptConfirmBody({ item }: { item: Item }) {
  const [others, setOthers] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    countOwnerPendingForListing(item.listingId)
      .then((total) => active && setOthers(Math.max(0, total - 1)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [item.listingId]);
  return (
    <Text className="text-sm leading-6 text-muted-foreground">
      {acceptConfirmLines(item.currentListingPrice, item.proposedAmount, others).join('\n')}
    </Text>
  );
}

/** "Đề xuất giá" tab of the rental requests screen (RECEIVED = landlord, SENT = renter). */
export default function NegotiationList({
  mode,
  highlightId,
  onChanged,
  onOpenChat,
}: {
  mode: 'RECEIVED' | 'SENT';
  /** From a PRICE_NEGOTIATION notification: select its sub-tab and highlight the card. */
  highlightId?: string;
  /** After an accept/reject/cancel, so the parent can refresh its pending badge. */
  onChanged?: () => void;
  /** Landlord "Nhắn tin": open a conversation with the renter. */
  onOpenChat?: (item: Item) => void;
}) {
  const landlord = mode === 'RECEIVED';
  const viewer = landlord ? 'OWNER' : 'RENTER';
  const showDialog = useDialog();
  const { confirm, askReason } = useActionDialog();
  const [tab, setTab] = useState<NegotiationTab>('PENDING');
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [linkNote, setLinkNote] = useState('');
  const [linked, setLinked] = useState<Item | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = landlord ? listOwnerNegotiations : listMyNegotiations;

  // Deep link: load the proposal by id, open the sub-tab holding its status and pin it on top of that tab.
  useEffect(() => {
    if (!highlightId) return;
    let active = true;
    getNegotiation(highlightId)
      .then((item) => {
        if (!active) return;
        const next = tabForStatus(item.status);
        if (!next) throw new Error('unknown status');
        setLinked(item);
        setTab(next);
        setPage(1);
        setOpenId(item.id);
        setLinkNote('Đề xuất giá bạn mở từ liên kết được đánh dấu bên dưới.');
      })
      .catch(() => {
        if (active)
          setLinkNote(
            'Không tìm thấy đề xuất giá này trong danh sách của bạn. Đề xuất có thể đã cũ hoặc không thuộc tài khoản này.'
          );
      });
    return () => {
      active = false;
    };
  }, [highlightId]);

  const load = useCallback(async () => {
    try {
      const res = await list(page, statusesForTab(tab).join(','));
      setItems(res.result ?? []);
      setTotalPages(Math.max(1, res.totalPages ?? 1));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [list, page, tab]);
  useEffect(() => {
    void load();
  }, [load]);

  const selectTab = (next: NegotiationTab) => {
    if (next === tab) return;
    setLoading(true);
    setTab(next);
    setPage(1);
  };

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
      if (item.id === linked?.id) setLinked(await getNegotiation(item.id).catch(() => null));
      await load();
      onChanged?.();
    }
  }

  const accept = async (item: Item) => {
    const ok = await confirm({
      title: 'Chấp nhận đề xuất giá',
      confirmLabel: 'Chấp nhận',
      cancelLabel: 'Hủy',
      description: <AcceptConfirmBody item={item} />,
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

  const avatar = (item: Item, size: number) => {
    const name = item.renterName || 'Khách thuê';
    return item.renterAvatarUrl ? (
      <Avatar uri={item.renterAvatarUrl} name={name} size={size} />
    ) : (
      <View
        style={{ width: size, height: size }}
        className="items-center justify-center rounded-full bg-primary-soft">
        <Text className="text-sm font-extrabold text-primary">{initials(name) || 'K'}</Text>
      </View>
    );
  };

  const badge = (item: Item) => {
    const deadline = formatDeadline(item.respondBy, Date.now());
    const pill = statusPill(item.status, viewer);
    return item.status === 'PENDING' && deadline.left ? (
      <Badge tone="warning" icon="time-outline">
        {deadline.left}
      </Badge>
    ) : (
      <Badge tone={pill.tone}>{pill.label}</Badge>
    );
  };

  // Compact row: who/what, proposed price and status. The full proposal and its actions open in a sheet.
  const row = (item: Item, index: number) => {
    const delta = priceDelta(item.currentListingPrice, item.proposedAmount);
    const highlighted = item.id === highlightId;
    const title = landlord ? item.renterName || 'Khách thuê' : item.listingTitle;
    return (
      <Pressable
        key={item.id}
        onPress={() => setOpenId(item.id)}
        accessibilityRole="button"
        accessibilityLabel={`${title}, đề xuất ${formatMillion(item.proposedAmount)} mỗi tháng. Xem chi tiết`}
        className={`min-h-14 flex-row items-center gap-3 px-3 py-3 active:opacity-80 ${index > 0 ? 'border-t border-border' : ''} ${highlighted ? 'bg-primary-soft' : ''}`}>
        {landlord ? avatar(item, 36) : <Thumbnail uri={item.listingThumbnailUrl} />}
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1">
            <Text numberOfLines={1} className="shrink text-sm font-semibold text-foreground">
              {title}
            </Text>
            {landlord && item.renterVerified ? (
              <Icon name="shield-checkmark" size={14} className="text-success" />
            ) : null}
          </View>
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            Đề xuất{' '}
            <Text className="font-bold text-foreground">{formatMillion(item.proposedAmount)}</Text>
            /tháng{delta.text ? ` · ${delta.text}` : ''}
          </Text>
        </View>
        {badge(item)}
        <Icon name="chevron-forward" size={16} className="text-muted-foreground" />
      </Pressable>
    );
  };

  const detail = (item: Item) => {
    const pending = item.status === 'PENDING';
    const delta = priceDelta(item.currentListingPrice, item.proposedAmount);
    const deadline = formatDeadline(item.respondBy, Date.now());
    const name = item.renterName || 'Khách thuê';
    return (
      <View className="gap-4">
        <View className="flex-row items-center gap-3">
          <Thumbnail uri={item.listingThumbnailUrl} />
          <Text numberOfLines={2} className="min-w-0 flex-1 text-sm font-semibold text-foreground">
            {item.listingTitle}
          </Text>
        </View>
        {landlord ? (
          <View className="flex-row items-center gap-3">
            {avatar(item, 40)}
            <View className="min-w-0 flex-1 gap-1">
              <Text numberOfLines={1} className="text-sm font-semibold text-foreground">
                {name}
              </Text>
              {item.renterVerified ? (
                <Badge tone="success" icon="shield-checkmark-outline">
                  Đã xác minh danh tính
                </Badge>
              ) : null}
            </View>
          </View>
        ) : null}
        <Text className="text-sm text-muted-foreground">
          Giá tin <Text className="line-through">{formatMillion(item.currentListingPrice)}</Text>
          {' → '}Đề xuất{' '}
          <Text className="font-bold text-foreground">{formatMillion(item.proposedAmount)}</Text>
          /tháng
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {delta.text ? <Badge tone="info">{delta.text}</Badge> : null}
          {badge(item)}
        </View>
        {item.message ? (
          <View className="gap-1 rounded-lg border-l-2 border-border bg-muted p-2.5">
            <Text className="text-xs font-semibold text-muted-foreground">
              {landlord ? 'Lời nhắn của khách' : 'Lời nhắn của bạn'}
            </Text>
            <Text className="text-sm text-foreground">“{item.message}”</Text>
          </View>
        ) : null}
        {item.rejectReason && !pending ? (
          <Text className="text-sm text-muted-foreground">Lý do: {item.rejectReason}</Text>
        ) : null}
        {pending && deadline.text ? (
          <Text className="text-xs text-muted-foreground">{deadline.text}</Text>
        ) : null}
      </View>
    );
  };

  const actions = (item: Item) =>
    item.status !== 'PENDING' ? null : (
      <View className="flex-row gap-2">
        {landlord ? (
          <>
            {onOpenChat ? (
              <ActionButton
                label="Nhắn tin"
                variant="secondary"
                onClick={() => {
                  setOpenId(null);
                  onOpenChat(item);
                }}
                className="flex-1"
              />
            ) : null}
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
    );

  // The linked proposal goes first on its own sub-tab, whatever page is open; a fresher copy from the page wins.
  const pinned =
    linked && tabForStatus(linked.status) === tab
      ? (items.find((item) => item.id === linked.id) ?? linked)
      : null;
  const shown = pinned ? [pinned, ...items.filter((item) => item.id !== pinned.id)] : items;
  const opened = openId
    ? (shown.find((item) => item.id === openId) ?? (linked?.id === openId ? linked : null))
    : null;

  // Landlord view groups proposals by listing; items arrive newest first.
  const groups = landlord
    ? [
        ...shown
          .reduce(
            (map, item) => map.set(item.listingId, [...(map.get(item.listingId) ?? []), item]),
            new Map<string, Item[]>()
          )
          .values(),
      ]
    : [shown];

  return (
    <View className="gap-3">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Lọc đề xuất theo trạng thái"
        className="-mx-4"
        contentContainerClassName="gap-2 px-4">
        {NEGOTIATION_TABS.map((t) => {
          const selected = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => selectTab(t.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              className={`min-h-11 justify-center rounded-full border px-4 active:opacity-80 ${selected ? 'border-brand bg-brand' : 'border-border bg-surface'}`}>
              <Text
                className={`text-sm font-semibold ${selected ? 'text-on-brand' : 'text-muted-foreground'}`}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {linkNote ? (
        <Text
          accessibilityLiveRegion="polite"
          className="rounded-xl border border-primary-border bg-primary-soft p-3 text-sm text-foreground">
          {linkNote}
        </Text>
      ) : null}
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
      ) : shown.length === 0 ? (
        <Text className="rounded-xl border border-dashed border-border bg-muted p-6 text-center text-sm text-muted-foreground">
          Không có đề xuất giá nào trong mục này.
        </Text>
      ) : (
        <View className="gap-4">
          {groups.map((group) => {
            return (
              <View
                key={group[0].listingId}
                className="overflow-hidden rounded-xl border border-border bg-surface">
                {landlord ? (
                  <View className="flex-row items-center gap-3 border-b border-border bg-muted px-3 py-2.5">
                    <Thumbnail uri={group[0].listingThumbnailUrl} />
                    <Text
                      numberOfLines={2}
                      className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                      {group[0].listingTitle}
                    </Text>
                    <Text className="text-xs text-muted-foreground">{group.length} đề xuất</Text>
                  </View>
                ) : null}
                {group.map(row)}
              </View>
            );
          })}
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
      {opened ? (
        <ModalShell
          title="Chi tiết đề xuất giá"
          icon="cash-outline"
          onClose={() => setOpenId(null)}
          footer={actions(opened)}>
          {detail(opened)}
        </ModalShell>
      ) : null}
    </View>
  );
}

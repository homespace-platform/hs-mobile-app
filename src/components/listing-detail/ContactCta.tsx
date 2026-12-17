import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import { checkKyc } from '@/components/appointment/booking/booking-flow';
import Icon from '@/components/Icon';
import {
  ctaState,
  RENTAL_HOLD_DURATION_LABEL,
  runRentalCta,
} from '@/components/rental/requests/logic';
import NegotiateModal from '@/components/negotiation/NegotiateModal';
import { startKyc } from '@/lib/kyc/client';
import { PERMISSIONS } from '@/lib/permissions';
import {
  formatDeadline,
  formatVnd,
  statusPill,
  type PriceNegotiationResponse,
} from '@/lib/price-negotiation';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import { toneParts } from '@/components/rental/shared/logic';
import { useFeatureGate } from '@/lib/use-feature-gate';
import { cancelNegotiation, getMyNegotiationForListing } from '@/services/priceNegotiationApi';
import { getUserProfileApi } from '@/services/userApi';
import { takeRentalIntent } from '@/lib/rental-intent';
import type { RentalRequestResponse } from '@/types/rental/rental-request.type';

// Visitor call-to-action block of the web overview card.
export default function ContactCta({
  status,
  publicListing,
  isNegotiable,
  listingId,
  listingPrice,
  isOwner,
  rentalRequest,
  hasActiveBooking,
  hasViewed,
  chatting,
  onChat,
  onOpenRequests,
  onOpenNegotiation,
  onOpenBookings,
  onBook,
  onRequestRental,
}: {
  status?: string;
  publicListing: boolean;
  isNegotiable: boolean;
  listingId: string;
  /** Monthly price in VND. */
  listingPrice: number;
  isOwner: boolean;
  rentalRequest: RentalRequestResponse | null;
  hasActiveBooking: boolean;
  /** The renter already finished a viewing of this listing. */
  hasViewed: boolean;
  chatting: boolean;
  onChat: () => void;
  onOpenRequests: () => void;
  /** "Xem đề xuất của tôi": the renter's "Đề xuất giá" tab with this proposal highlighted. */
  onOpenNegotiation: (negotiationId: string) => void;
  onOpenBookings: () => void;
  /** Called once the permission and KYC gates pass. */
  onBook: () => void;
  /** Called once the owner, permission/profile and KYC gates pass. */
  onRequestRental: () => void;
}) {
  const showDialog = useDialog();
  const ownerNotice = (message: string) => showDialog('Thông báo', message);
  const bookingDisabled = !publicListing && !hasActiveBooking;
  // Never viewed this listing and no viewing booked: suggest viewing first (a hint, never a block).
  const needsViewFirst = !hasActiveBooking && !hasViewed;
  const bookGate = useFeatureGate(PERMISSIONS.APPOINTMENT_BOOK);
  const rentalGate = useFeatureGate(PERMISSIONS.RENTAL_REQUEST_CREATE);
  const cta = ctaState(rentalRequest?.status, status);
  const [checkingKyc, setCheckingKyc] = useState(false);
  const [checkingRental, setCheckingRental] = useState(false);
  const [negotiation, setNegotiation] = useState<PriceNegotiationResponse | null>(null);
  const [negotiateOpen, setNegotiateOpen] = useState(false);
  const [cancellingOffer, setCancellingOffer] = useState(false);
  const showNegotiation = isNegotiable && publicListing && !isOwner;
  const checking = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!showNegotiation) return;
    let active = true;
    getMyNegotiationForListing(listingId)
      .then((row) => active && setNegotiation(row))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [showNegotiation, listingId]);

  async function openNegotiation() {
    if (checking.current) return;
    checking.current = true;
    const kyc = await checkKyc(getUserProfileApi);
    checking.current = false;
    if (!mounted.current) return;
    if (kyc === 'verified') return setNegotiateOpen(true);
    explainKyc(kyc);
  }

  async function cancelOffer() {
    if (negotiation?.status !== 'PENDING' || cancellingOffer) return;
    setCancellingOffer(true);
    try {
      const cancelled = await cancelNegotiation(negotiation.id);
      if (mounted.current) setNegotiation(cancelled);
      showDialog('Thành công', 'Đã hủy đề xuất giá.', undefined, 'success');
    } catch (error) {
      showDialog(
        'Thông báo',
        getApiErrorMessage(error, 'Chưa hủy được đề xuất. Vui lòng thử lại.')
      );
    } finally {
      if (mounted.current) setCancellingOffer(false);
    }
  }

  async function openBooking() {
    if (checking.current || !bookGate.guard()) return;
    checking.current = true;
    setCheckingKyc(true);
    const kyc = await checkKyc(getUserProfileApi);
    checking.current = false;
    if (!mounted.current) return;
    setCheckingKyc(false);
    if (kyc === 'verified') return onBook();
    explainKyc(kyc);
  }

  function explainKyc(kyc: 'unverified' | 'unavailable') {
    if (kyc === 'unavailable') {
      return showDialog(
        'Thông báo',
        'Đang tải thông tin tài khoản. Vui lòng thử lại trong giây lát.'
      );
    }
    showDialog('Thông báo', 'Vui lòng xác minh danh tính (KYC) trước khi thực hiện thao tác này.', [
      { text: 'Đóng', style: 'cancel' },
      { text: 'Xác minh ngay', onPress: () => void startKyc() },
    ]);
  }

  async function openRentalForm() {
    if (checking.current) return;
    checking.current = true;
    const outcome = await runRentalCta({
      isOwner,
      guard: rentalGate.guard,
      checkKyc: () => {
        setCheckingRental(true);
        return checkKyc(getUserProfileApi);
      },
    });
    checking.current = false;
    if (!mounted.current) return;
    setCheckingRental(false);
    if (outcome === 'owner')
      return ownerNotice('Bạn là chủ bài đăng này, không thể tự gửi yêu cầu thuê.');
    if (outcome === 'verified') {
      if (!needsViewFirst) return onRequestRental();
      return showDialog(
        'Nên xem nhà trước khi thuê',
        'Bạn chưa có lịch xem cho nhà này. HomeSpace khuyến khích ưu tiên đặt lịch xem trước để đảm bảo nhà đúng như mô tả, rồi mới gửi yêu cầu thuê và đặt cọc.',
        [
          { text: 'Đặt lịch xem trước', onPress: () => void openBooking() },
          { text: 'Vẫn gửi yêu cầu thuê', onPress: onRequestRental },
          { text: 'Đóng', style: 'cancel' },
        ],
        'warning'
      );
    }
    if (outcome !== 'locked') explainKyc(outcome);
  }

  // Opened from an accepted price proposal ("Gửi yêu cầu thuê"): start the form once, through the same gates.
  const openRentalFormRef = useRef(openRentalForm);
  openRentalFormRef.current = openRentalForm;
  useEffect(() => {
    if (cta === 'request' && takeRentalIntent(listingId)) void openRentalFormRef.current();
  }, [cta, listingId]);

  return (
    <View className="mt-5 gap-3 border-t border-border pt-5">
      <Text className="text-base font-bold text-foreground">Bạn quan tâm đến căn này?</Text>

      {cta === 'pending' || cta === 'accepted' ? (
        <View className="items-center gap-2">
          <Pressable
            onPress={onOpenRequests}
            accessibilityRole="button"
            accessibilityHint={
              cta === 'pending'
                ? 'Xem yêu cầu thuê đang chờ duyệt của bạn'
                : `Yêu cầu thuê đã được duyệt và đang giữ chỗ trong ${RENTAL_HOLD_DURATION_LABEL}! Bấm để xem chi tiết`
            }
            className={`min-h-12 w-full flex-row items-center justify-center gap-2 rounded-xl border px-4 py-3.5 ${cta === 'pending' ? 'border-warning bg-warning-soft' : 'border-success bg-success-soft'}`}>
            <Icon
              name={cta === 'pending' ? 'time-outline' : 'checkmark-circle'}
              size={18}
              className={cta === 'pending' ? 'text-warning' : 'text-success'}
            />
            <Text
              className={`shrink text-sm font-bold ${cta === 'pending' ? 'text-warning' : 'text-success'}`}>
              {cta === 'pending'
                ? 'Đã gửi yêu cầu thuê (Chờ duyệt)'
                : 'Yêu cầu được duyệt (Đang giữ chỗ)'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onOpenRequests}
            accessibilityRole="link"
            className="min-h-11 flex-row items-center justify-center gap-1">
            <Text className="text-xs font-semibold text-primary">Xem yêu cầu của tôi</Text>
            <Icon name="open-outline" size={12} className="text-primary" />
          </Pressable>
        </View>
      ) : cta === 'reserved' ? (
        <View
          accessible
          accessibilityRole="button"
          accessibilityHint={`Địa điểm cho thuê này đang được giữ chỗ trong ${RENTAL_HOLD_DURATION_LABEL} cho một khách thuê khác`}
          accessibilityState={{ disabled: true }}
          className="min-h-12 w-full flex-row items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 py-3.5">
          <Icon name="shield-checkmark-outline" size={18} className="text-muted-foreground" />
          <Text className="text-sm font-bold text-muted-foreground">Đang giữ chỗ (Tạm khóa)</Text>
        </View>
      ) : cta === 'closed' ? (
        <View className="rounded-xl border border-border bg-muted p-3">
          <Text className="text-center text-sm font-medium text-muted-foreground">
            Tin hiện không nhận yêu cầu thuê mới
          </Text>
        </View>
      ) : (
        <Pressable
          onPress={() => void openRentalForm()}
          accessibilityRole="button"
          accessibilityHint={rentalGate.title ?? 'Gửi yêu cầu thuê nhà trực tiếp tới chủ nhà'}
          accessibilityState={{ busy: checkingRental }}
          className="min-h-12 w-full flex-row items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5">
          {checkingRental ? (
            <ActivityIndicator className="text-on-brand" />
          ) : (
            <Icon name="home-outline" size={18} className="text-on-brand" />
          )}
          <Text className="text-sm font-bold text-on-brand">Yêu cầu thuê nhà</Text>
        </Pressable>
      )}
      {cta === 'request' && !isOwner && needsViewFirst ? (
        <View className="rounded-lg bg-surface px-3 py-2">
          <Text className="text-xs leading-5 text-muted-foreground">
            Bạn chưa xem nhà này. Nên đặt lịch xem trước để đảm bảo quyền lợi trước khi thuê và đặt
            cọc.
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-2.5">
        <Pressable
          disabled={bookingDisabled}
          onPress={() => {
            if (!publicListing) return onOpenBookings();
            if (isOwner) {
              return ownerNotice('Bạn là chủ bài đăng này, không thể tự đặt lịch xem nhà.');
            }
            void openBooking();
          }}
          accessibilityRole="button"
          accessibilityHint={
            bookGate.title ?? 'Đặt lịch gặp trực tiếp chủ nhà tại địa điểm cho thuê'
          }
          accessibilityState={{ disabled: bookingDisabled, busy: checkingKyc }}
          className={`min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 ${hasActiveBooking ? 'border-success bg-success-soft' : 'border-border bg-surface'} ${bookingDisabled ? 'opacity-50' : ''}`}>
          {checkingKyc ? (
            <ActivityIndicator className="text-primary" />
          ) : (
            <Icon
              name={hasActiveBooking ? 'checkmark-circle' : 'calendar-outline'}
              size={16}
              className={hasActiveBooking ? 'text-success' : 'text-primary'}
            />
          )}
          <Text
            numberOfLines={1}
            className={`text-sm font-bold ${hasActiveBooking ? 'text-success' : 'text-foreground'}`}>
            {hasActiveBooking ? 'Lịch xem của bạn' : 'Đặt lịch xem'}
          </Text>
        </Pressable>
        {showNegotiation && !negotiation ? (
          <Pressable
            onPress={() => void openNegotiation()}
            accessibilityRole="button"
            accessibilityHint="Đề xuất giá thuê, tiền cọc hoặc các điều khoản mong muốn"
            className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5">
            <Icon name="cash-outline" size={16} className="text-muted-foreground" />
            <Text numberOfLines={1} className="text-sm font-bold text-foreground">
              Thương lượng
            </Text>
          </Pressable>
        ) : null}
      </View>

      {showNegotiation && negotiation
        ? (() => {
            const pill = statusPill(negotiation.status, 'RENTER');
            const pillParts = toneParts(pill.tone);
            const deadline = formatDeadline(negotiation.respondBy, Date.now());
            const rejected =
              negotiation.status === 'REJECTED' || negotiation.status === 'AUTO_REJECTED';
            const requestSent = cta === 'pending' || cta === 'accepted';
            const secondary =
              'min-h-11 w-full flex-row items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3';
            return (
              <View className="gap-2 rounded-xl border border-border bg-muted p-3">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="text-sm font-semibold text-foreground">Đề xuất giá của bạn</Text>
                  <View className={`rounded-full border px-2.5 py-1 ${pillParts.box}`}>
                    <Text className={`text-xs font-semibold ${pillParts.text}`}>{pill.label}</Text>
                  </View>
                </View>
                <Text className="text-sm text-foreground">
                  {negotiation.status === 'ACCEPTED' ? 'Chủ nhà đã đồng ý giá ' : 'Bạn đã đề xuất '}
                  <Text className="font-bold">{formatVnd(negotiation.proposedAmount)}</Text>
                  /tháng.
                </Text>
                {negotiation.status === 'PENDING' && deadline.text ? (
                  <Text className="text-xs text-muted-foreground">
                    {deadline.text}
                    {deadline.left ? ` · ${deadline.left.toLowerCase()}` : ''}
                  </Text>
                ) : null}
                {rejected && negotiation.rejectReason ? (
                  <Text className="text-sm text-muted-foreground">
                    Lý do: {negotiation.rejectReason}
                  </Text>
                ) : null}
                {negotiation.status === 'PENDING' ? (
                  <Pressable
                    onPress={() => void cancelOffer()}
                    disabled={cancellingOffer}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: cancellingOffer, busy: cancellingOffer }}
                    className={`${secondary} ${cancellingOffer ? 'opacity-60' : ''}`}>
                    <Text className="text-sm font-semibold text-foreground">Hủy đề xuất</Text>
                  </Pressable>
                ) : negotiation.status === 'ACCEPTED' ? (
                  requestSent ? null : (
                    <Pressable
                      onPress={() => void openRentalForm()}
                      accessibilityRole="button"
                      accessibilityState={{ busy: checkingRental }}
                      className="min-h-11 w-full flex-row items-center justify-center gap-2 rounded-xl bg-brand px-3">
                      {checkingRental ? (
                        <ActivityIndicator className="text-on-brand" />
                      ) : (
                        <Icon name="home-outline" size={16} className="text-on-brand" />
                      )}
                      <Text className="text-sm font-bold text-on-brand">Gửi yêu cầu thuê</Text>
                    </Pressable>
                  )
                ) : (
                  <Pressable
                    onPress={() => void openNegotiation()}
                    accessibilityRole="button"
                    className={secondary}>
                    <Icon name="cash-outline" size={16} className="text-muted-foreground" />
                    <Text className="text-sm font-semibold text-foreground">Gửi đề xuất mới</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => onOpenNegotiation(negotiation.id)}
                  accessibilityRole="link"
                  className="min-h-11 flex-row items-center justify-center gap-1">
                  <Text className="text-xs font-semibold text-primary">Xem đề xuất của tôi</Text>
                  <Icon name="open-outline" size={12} className="text-primary" />
                </Pressable>
              </View>
            );
          })()
        : null}

      <Pressable
        onPress={onChat}
        disabled={chatting}
        accessibilityRole="button"
        accessibilityState={{ disabled: chatting, busy: chatting }}
        className="min-h-11 w-full flex-row items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5">
        {chatting ? (
          <ActivityIndicator className="text-muted-foreground" />
        ) : (
          <Icon name="chatbubble-outline" size={16} className="text-muted-foreground" />
        )}
        <Text className="text-sm font-semibold text-foreground">
          {chatting ? 'Đang mở...' : 'Nhắn tin với chủ nhà'}
        </Text>
      </Pressable>
      {negotiateOpen ? (
        <NegotiateModal
          listingId={listingId}
          price={listingPrice}
          onClose={() => setNegotiateOpen(false)}
          onCreated={setNegotiation}
        />
      ) : null}
    </View>
  );
}

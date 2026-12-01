// Port of hs-web-app components/rental-request/RentalRequestAiReviewModal.tsx.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import Icon from '@/components/Icon';
import ActionButton from '@/components/rental/shared/ActionButton';
import ModalShell from '@/components/rental/shared/ModalShell';
import { getApiErrorMessage } from '@/lib/rental/apiError';
import rentalRequestService from '@/services/rental/rental-request.service';
import type { RentalReview } from '@/types/rental/rental-request.type';

import AiText from './AiText';
import { comparisonRows, reviewFacts, reviewScore } from './logic';

/** Ranking of competing PENDING requests of one listing. Read-only: accepting still goes through the normal dialog. */
export default function RentalRequestAiReviewModal({
  listingId,
  listingTitle,
  onClose,
  onAccept,
}: {
  listingId: string;
  listingTitle: string;
  onClose: () => void;
  onAccept: (requestId: string) => void;
}) {
  const alive = useRef(false);
  const [review, setReview] = useState<RentalReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const next = await rentalRequestService.reviewCompeting(listingId);
      if (alive.current) setReview(next);
    } catch (e) {
      if (alive.current) {
        setReview(null);
        setError(
          getApiErrorMessage(e, 'Chưa đánh giá được các yêu cầu lúc này. Vui lòng thử lại.')
        );
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const byAi = review?.source === 'AI';

  return (
    <ModalShell
      icon={byAi ? 'sparkles' : undefined}
      title={
        <View className="shrink">
          <Text accessibilityRole="header" className="text-base font-bold text-foreground">
            {byAi ? 'AI đánh giá yêu cầu thuê' : 'So sánh yêu cầu thuê'}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {listingTitle}
          </Text>
        </View>
      }
      closeLabel={byAi ? 'Đóng đánh giá AI' : 'Đóng so sánh'}
      onClose={onClose}
      footer={
        <>
          <ActionButton
            label="Đánh giá lại"
            variant="secondary"
            disabled={loading}
            onClick={() => void load()}
          />
          <ActionButton label="Đóng" variant="secondary" onClick={onClose} />
        </>
      }>
      <View className="gap-4">
        {loading ? (
          <Text accessibilityRole="progressbar" className="text-sm text-muted-foreground">
            Đang đọc và so sánh các yêu cầu…
          </Text>
        ) : null}
        {error ? (
          <Text
            accessibilityRole="alert"
            className="rounded-xl border border-warning bg-warning-soft p-3 text-sm text-warning">
            {error}
          </Text>
        ) : null}

        {review ? (
          <>
            {byAi ? (
              <View className="gap-2 rounded-xl border border-success bg-success-soft p-4">
                <View className="flex-row items-center gap-2">
                  <Icon name="checkmark-circle" size={16} className="text-success" />
                  <Text className="text-sm font-bold text-success">Đề xuất cho chủ nhà</Text>
                </View>
                <AiText content={review.summary} />
              </View>
            ) : (
              <Text className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">
                AI tạm thời chưa chấm điểm được. Dưới đây là thông tin các yêu cầu để bạn tự so sánh.
              </Text>
            )}

            <View className="gap-3">
              {comparisonRows(review).map((row) => {
                const score = reviewScore(review, row);
                return (
                  <View
                    key={row.requestId}
                    className={`gap-2 rounded-xl border p-4 ${byAi && row.rank === 1 ? 'border-success' : 'border-border'}`}>
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="shrink flex-row items-center gap-2">
                        {byAi ? (
                          <View className="h-6 w-6 items-center justify-center rounded-full bg-primary-soft">
                            <Text className="text-xs text-primary">{row.rank}</Text>
                          </View>
                        ) : null}
                        <Text className="shrink text-sm font-semibold text-foreground">
                          {row.renterName}
                        </Text>
                      </View>
                      {byAi ? (
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {score}/100
                        </Text>
                      ) : null}
                    </View>
                    {byAi ? (
                      <View
                        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants">
                        <View
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
                        />
                      </View>
                    ) : null}
                    <View className="flex-row flex-wrap gap-1.5">
                      {reviewFacts(row).map((item) => (
                        <Text
                          key={item}
                          className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-foreground">
                          {item}
                        </Text>
                      ))}
                    </View>
                    {row.renterNote ? (
                      <Text className="text-xs italic text-muted-foreground">
                        Lời nhắn: “{row.renterNote}”
                      </Text>
                    ) : null}
                    {row.strengths.map((item) => (
                      <Text key={item} className="text-xs text-success">
                        ✓ {item}
                      </Text>
                    ))}
                    {row.weaknesses.map((item) => (
                      <Text key={item} className="text-xs text-warning">
                        • {item}
                      </Text>
                    ))}
                    <View className="items-end">
                      <ActionButton
                        label="Chấp thuận yêu cầu này"
                        variant="secondary"
                        hint={`Chấp thuận yêu cầu của ${row.renterName}`}
                        onClick={() => {
                          onClose();
                          onAccept(row.requestId);
                        }}
                      />
                    </View>
                  </View>
                );
              })}
            </View>

            <View className="flex-row items-start gap-1.5">
              <Icon name="warning-outline" size={14} className="mt-0.5 text-muted-foreground" />
              <Text className="flex-1 text-xs text-muted-foreground">
                {byAi
                  ? 'Điểm do AI chấm theo lợi ích chủ nhà từ thời hạn, số người ở, ngày dọn vào, tiền cọc, phương tiện và lời nhắn. Đây chỉ là gợi ý; bạn là người quyết định chấp thuận hay từ chối.'
                  : 'Đây chỉ là thông tin để tham khảo; bạn là người quyết định chấp thuận hay từ chối.'}
              </Text>
            </View>
          </>
        ) : null}
      </View>
    </ModalShell>
  );
}

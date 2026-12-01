// hs-web-app components/rental-request/RentalContractFallbackButton.tsx (B-231).
import ActionButton from '@/components/rental/shared/ActionButton';
import { canOfferContractFallback } from '@/lib/rental/rental-contract-fallback';
import type { RentalOnboarding } from '@/services/rental/rental-onboarding.service';
import type { ContractResponse } from '@/types/rental/contract.type';
import type { RentalRequestResponse } from '@/types/rental/rental-request.type';

import type { Mode } from './logic';

/** Landlord's explicit retry that creates the lease draft; renders nothing unless the server state allows it. */
export default function RentalContractFallbackButton({
  request,
  mode,
  contract,
  view,
  busy,
  disabled,
  onCreate,
  className,
}: {
  request: RentalRequestResponse;
  mode: Mode;
  contract?: ContractResponse | null;
  view?: RentalOnboarding | null;
  busy: boolean;
  disabled: boolean;
  onCreate?: (request: RentalRequestResponse) => void;
  className?: string;
}) {
  if (!onCreate || !canOfferContractFallback(request, mode, contract, view)) return null;
  return (
    <ActionButton
      label={busy ? 'Đang tạo hợp đồng…' : 'Tạo hợp đồng'}
      icon="document-text-outline"
      busy={busy}
      disabled={disabled}
      hint="Thử tạo bản nháp theo luồng hiện tại. Nếu chưa có mẫu đã phát hành, cần quản trị viên bổ sung mẫu."
      onClick={() => onCreate(request)}
      className={className}
    />
  );
}

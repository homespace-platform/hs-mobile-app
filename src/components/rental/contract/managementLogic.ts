import type { Management, ManagementAction } from '@/services/rental/contract-management.service';

export const managementTitles: Record<Management['status'], string> = {
  MANAGED: 'Quản lý hợp đồng',
  STOP_REQUESTED: 'Đề nghị dừng quản lý',
  EXTERNAL_MANAGEMENT: 'Quản lý ngoài HomeSpace',
  PAUSED_INACTIVITY: 'Tạm dừng do không hoạt động',
};

export const actionLabels: Record<ManagementAction, string> = {
  REQUEST_STOP: 'Đề nghị dùng hợp đồng giấy',
  APPROVE_STOP: 'Đồng ý dừng quản lý',
  DECLINE_STOP: 'Từ chối dừng',
  WITHDRAW_STOP: 'Rút đề nghị dừng',
  KEEP_ACTIVE: 'Tiếp tục quản lý',
  REQUEST_RESUME: 'Đề nghị bật lại quản lý',
  APPROVE_RESUME: 'Đồng ý bật lại',
  DECLINE_RESUME: 'Từ chối bật lại',
  WITHDRAW_RESUME: 'Rút đề nghị bật lại',
  CONTINUE_LEASE: 'Tiếp tục hợp đồng',
  TERMINATE: 'Chấm dứt ngay theo kết quả',
  HANDOVER: 'Xác nhận đã nhận lại nhà',
};
export const resumes = (action: ManagementAction) =>
  action === 'APPROVE_RESUME' || action === 'REQUEST_RESUME';
export const choosesOutcome = (action: ManagementAction) =>
  action === 'TERMINATE' || action === 'CONTINUE_LEASE';
export const resumeMessage =
  'Hai bên đồng ý thì bật lại từ kỳ tiếp theo, không lập bù hóa đơn. Tiền thuê kỳ đầu khi bật lại và điện nước trong khoảng dừng do hai bên tự thu xếp.';
const stopMessage =
  'Khi cả hai đồng ý, HomeSpace sẽ dừng quản lý từ kỳ tiếp theo. Hợp đồng vẫn còn hiệu lực, các khoản đã phát sinh vẫn được giữ nguyên.';
export function managementMessage(action: ManagementAction, winner?: Management['winner']) {
  switch (action) {
    case 'REQUEST_STOP':
    case 'APPROVE_STOP':
      return stopMessage;
    case 'REQUEST_RESUME':
    case 'APPROVE_RESUME':
      return resumeMessage;
    case 'KEEP_ACTIVE':
      return 'Xác nhận bạn vẫn sử dụng HomeSpace để quản lý hợp đồng và phát hành hóa đơn.';
    case 'TERMINATE':
      return (
        'Chấm dứt ngay hợp đồng thuê và hợp đồng cọc liên quan. ' +
        (winner === 'LANDLORD'
          ? 'Chủ nhà giữ khoản cọc đang giữ.'
          : 'Chủ nhà phải hoàn phần cọc đang giữ cho người thuê.') +
        ' Tiền không tự động chuyển. Không thể hoàn tác.'
      );
    case 'CONTINUE_LEASE':
      return 'Bạn chọn tiếp tục hợp đồng và không dùng quyền chấm dứt theo kết quả khiếu nại này.';
    case 'HANDOVER':
      return 'Chỉ xác nhận khi người thuê đã dọn đi, bạn đã nhận lại nhà và đầy đủ chìa khóa.';
    default:
      return 'Đề nghị sẽ kết thúc. Phương thức quản lý hiện tại được giữ nguyên.';
  }
}

export function meterStart(input: string) {
  const value = input.trim().replace(',', '.');
  return /^\d{1,12}(\.\d{1,3})?$/.test(value) ? Number(value) : null;
}

export function managementBody(
  state: Management,
  action: ManagementAction,
  landlord: boolean,
  electricity: string,
  water: string
) {
  if (!state.actions.includes(action)) return null;
  const body: {
    revision: number;
    complaintId?: string;
    electricityStart?: number;
    waterStart?: number;
  } = { revision: state.revision };
  if (choosesOutcome(action)) {
    if (!state.complaintId || state.winner !== (landlord ? 'LANDLORD' : 'TENANT')) return null;
    body.complaintId = state.complaintId;
  }
  if (landlord && resumes(action)) {
    if (state.needsElectricityStart) {
      const n = meterStart(electricity);
      if (n === null) return null;
      body.electricityStart = n;
    }
    if (state.needsWaterStart) {
      const n = meterStart(water);
      if (n === null) return null;
      body.waterStart = n;
    }
  }
  return body;
}

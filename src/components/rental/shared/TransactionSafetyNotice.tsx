import { Text, View } from 'react-native';

import { PolicyNotice } from './PolicyNotice';

export function receiptCheck(amount: string, cash: boolean) {
  return cash
    ? `Hãy kiểm đếm tiền mặt. Chỉ xác nhận khi đã nhận đủ ${amount}.`
    : `Hãy kiểm tra tài khoản của bạn. Chỉ xác nhận khi đã nhận đủ ${amount}. Đừng chỉ dựa vào ảnh chuyển khoản.`;
}

const reminders = {
  request: {
    title: 'Thuê nhà an toàn',
    tip: 'Hãy xem nhà và xác minh người cho thuê. Ưu tiên giao dịch trực tiếp khi bạn đã kiểm tra đủ thông tin.',
  },
  transfer: {
    title: 'Trước khi chuyển khoản',
    tip: 'Kiểm tra tên, số tài khoản và số tiền. Nếu thông tin không khớp, hãy dừng và hỏi lại. Nhớ lưu chứng từ.',
  },
  invoice: {
    title: 'Kiểm tra hóa đơn',
    tip: 'Đối chiếu kỳ thuê, từng khoản phí và tổng tiền. Nếu chuyển khoản, hãy kiểm tra đúng tài khoản chủ nhà.',
  },
  settlement: {
    title: 'Kiểm tra khoản quyết toán',
    tip: 'Kiểm tra các khoản khấu trừ, số tiền phải trả hoặc hoàn lại và tài khoản bên nhận.',
  },
  complaint: {
    title: 'Gửi khiếu nại và bảo vệ quyền lợi',
    tip: 'Nêu rõ sự việc, thời điểm và đề nghị của bạn. Gửi chứng cứ liên quan và che thông tin riêng tư không cần thiết.',
  },
};

const guidance = [
  ['Giao tiền trực tiếp', 'HomeSpace không nhận, giữ hay thu hồi tiền thuê và tiền cọc. Chỉ thanh toán khi bạn đã xác minh người nhận và có thể kiểm tra giao dịch. Giữ lại chứng từ ngân hàng hoặc biên nhận tiền mặt.'],
  ['Khi có tranh chấp', 'Bạn có thể gửi khiếu nại trên HomeSpace. Quản trị viên xem xét bằng chứng của hai bên và đưa ra kết luận trên nền tảng. Hai bên vẫn trực tiếp thanh toán hoặc hoàn tiền cho nhau.'],
  ['Tiền cọc được xử lý thế nào?', 'Khi hợp đồng thuê đang có hiệu lực và kết luận cho phép lựa chọn, bên thắng có 7 ngày từ khi có kết luận để chọn tiếp tục hoặc chấm dứt hợp đồng nếu đủ điều kiện. Nếu chọn tiếp tục hoặc không chọn đúng hạn, hợp đồng tiếp tục và tiền cọc giữ nguyên.'],
  ['Nếu chọn chấm dứt', 'Nếu chủ nhà thắng, chủ nhà được giữ phần cọc còn lại. Nếu người thuê thắng, chủ nhà phải hoàn phần cọc còn giữ trong 15 ngày kể từ khi chấm dứt. Chỉ xác nhận khi đã nhận đủ tiền hoàn. Quy tắc này không áp dụng cho hợp đồng miễn cọc.'],
] as const;

export default function TransactionSafetyNotice({ kind }: { kind: keyof typeof reminders }) {
  const { title, tip } = reminders[kind];
  const warning = kind !== 'request' && kind !== 'complaint';
  return (
    <PolicyNotice
      tone={warning ? 'warning' : 'info'}
      icon={warning ? 'shield-outline' : 'shield-checkmark-outline'}
      title={title}
      actionLabel="Xem hướng dẫn giao dịch và xử lý tiền cọc"
      summary={
        <>
          <Text className="font-bold">{title}{'\n'}</Text>
          {tip}{kind !== 'complaint' && ' HomeSpace không giữ tiền của hai bên.'}
          <Text className="font-semibold underline">{'\n'}Xem hướng dẫn về khiếu nại và tiền cọc</Text>
        </>
      }>
      <View className="gap-3">
        <Text className="text-sm leading-6 text-foreground">{tip}</Text>
        {guidance.map(([heading, body]) => (
          <View key={heading} className="gap-1">
            <Text className="text-sm font-bold text-foreground">{heading}</Text>
            <Text className="text-sm leading-6 text-secondary">{body}</Text>
          </View>
        ))}
      </View>
    </PolicyNotice>
  );
}

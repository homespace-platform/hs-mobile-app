// Port of hs-web-app/data/ai-rag-topics.ts (sidebar "Gợi ý") and AI_QUICK_TOPICS of data/mock-chat-data.ts.
// Suggested questions grouped by topic; wording mirrors the AI knowledge base headings
// (hs-ai-service/src/homespace_ai/knowledge/seed) so retrieval finds the right section.
export type AiRagTopic = { id: string; title: string; desc: string; questions: string[] };

export const AI_RAG_TOPICS: AiRagTopic[] = [
  {
    id: 'start',
    title: 'Bắt đầu với HomeSpace',
    desc: 'Nền tảng, tính năng và trợ lý AI',
    questions: [
      'HomeSpace là gì và có những tính năng nào?',
      'Tôi nên đọc hướng dẫn nào cho nhu cầu của mình?',
      'Trợ lý AI của HomeSpace làm được gì và không làm được gì?',
      'Khách chưa đăng nhập hỏi trợ lý AI được bao nhiêu câu?',
    ],
  },
  {
    id: 'renter',
    title: 'Thuê nhà từng bước',
    desc: 'Bấm nút nào, ở đâu, từ xem tin đến nhận nhà',
    questions: [
      'Tôi muốn thuê phòng này thì cần làm gì trên giao diện?',
      'Tôi cần chuẩn bị gì trước khi đặt lịch hoặc gửi yêu cầu thuê?',
      'Gửi yêu cầu thuê phải điền gì và chủ nhà thấy gì?',
      'Khi chủ nhà chấp thuận thì tôi phải làm gì tiếp?',
      'Tiền cọc và tiền thuê tháng đầu phải chuyển lúc nào?',
      'Vì sao tôi không gửi được yêu cầu thuê?',
      'Tôi xem mọi thứ ở đâu trong Bảng điều khiển của người thuê?',
    ],
  },
  {
    id: 'search',
    title: 'Tìm nhà & xem nhà',
    desc: 'Bộ lọc, bản đồ, yêu thích, lịch xem nhà',
    questions: [
      'Làm sao để chọn tỉnh/thành và phường/xã để xem tin?',
      'Làm sao để dùng bộ lọc tìm kiếm?',
      'Làm sao để lưu tin yêu thích và xem lại?',
      'Làm sao để đặt lịch xem nhà?',
      'Vì sao tôi không đặt được lịch xem nhà?',
      'Làm sao để đổi giờ hoặc hủy lịch xem nhà?',
    ],
  },
  {
    id: 'kyc',
    title: 'Xác minh danh tính (eKYC)',
    desc: 'Vì sao cần CCCD, cách xác minh, lỗi thường gặp',
    questions: [
      'eKYC là gì và vì sao HomeSpace bắt xác minh danh tính?',
      'Những việc nào cần đã xác minh KYC?',
      'Làm sao để xác minh KYC trên web?',
      'Vì sao xác minh KYC của tôi thất bại và tôi nên làm gì?',
      'Dữ liệu CCCD và khuôn mặt của tôi được bảo vệ ra sao?',
      '"Hồ sơ đầy đủ" là gì và vì sao tôi bị chặn khi bấm một nút?',
    ],
  },
  {
    id: 'smartca',
    title: 'Ký số VNPT SmartCA',
    desc: 'Chữ ký số là gì, đăng ký và ký hợp đồng',
    questions: [
      'VNPT SmartCA là gì?',
      'Làm sao để có tài khoản và chứng thư VNPT SmartCA?',
      'Làm sao để ký hợp đồng bằng VNPT SmartCA?',
      'Vì sao tôi không bấm được nút ký hoặc không thấy nút ký?',
      'Hợp đồng cọc và hợp đồng thuê khác nhau thế nào khi ký?',
      'Bằng chứng blockchain là gì?',
    ],
  },
  {
    id: 'contract',
    title: 'Hợp đồng thuê',
    desc: 'Trạng thái, phụ lục, gia hạn, chấm dứt sớm',
    questions: [
      'Một giao dịch thuê gồm những hợp đồng nào?',
      'Trạng thái hợp đồng trên giao diện nghĩa là gì?',
      'Làm sao để gia hạn hợp đồng thuê?',
      'Phụ lục hợp đồng hoạt động thế nào?',
      'Làm sao để chấm dứt hợp đồng thuê sớm khi hai bên đồng ý?',
      'Làm sao để hủy và hoàn tiền khi đã chuyển cọc nhưng chưa ký xong hợp đồng thuê?',
    ],
  },
  {
    id: 'payment',
    title: 'Thanh toán, hóa đơn & hoàn cọc',
    desc: 'Chuyển khoản, chứng từ, hóa đơn tháng, trả nhà',
    questions: [
      'Làm sao để báo đã chuyển khoản và tải chứng từ?',
      'Nếu chủ nhà không xác nhận đã nhận tiền thì sao?',
      'Hóa đơn hằng tháng được phát hành khi nào?',
      'Hạn thanh toán và phí chậm thanh toán là bao nhiêu?',
      'Khi trả nhà thì tiền cọc được hoàn thế nào?',
      'Tôi không đồng ý khoản khấu trừ cọc thì phải làm gì?',
    ],
  },
  {
    id: 'landlord',
    title: 'Cho thuê & đăng tin',
    desc: 'Đăng tin, chi nhánh, duyệt khách, thu tiền',
    questions: [
      'Làm sao để trở thành chủ nhà trên HomeSpace?',
      'Chủ nhà đăng tin cho thuê như thế nào?',
      'Tin đăng được kiểm duyệt như thế nào?',
      'Chi nhánh / Tòa nhà là gì và tạo như thế nào?',
      'Làm sao để duyệt yêu cầu thuê của khách?',
      'Sau khi chấp thuận, tôi thu cọc và tiền tháng đầu thế nào?',
    ],
  },
  {
    id: 'membership',
    title: 'Gói hội viên',
    desc: 'Lượt đăng tin, giá gói, thanh toán, biên nhận',
    questions: [
      'Gói hội viên của HomeSpace là gì?',
      'Các gói có giá và giới hạn thế nào?',
      'Làm sao để mua hoặc nâng cấp gói?',
      'Tôi lỡ bấm thanh toán hai lần hoặc trả trùng thì sao?',
      'Biên nhận gói hội viên xem và tải ở đâu?',
    ],
  },
  {
    id: 'account',
    title: 'Tài khoản & cài đặt',
    desc: 'Đăng nhập, hồ sơ, ngân hàng, thông báo',
    questions: [
      'Làm sao để đăng ký và đăng nhập HomeSpace?',
      'Tôi quên mật khẩu thì làm sao?',
      'Làm sao để thêm tài khoản ngân hàng?',
      'Email nào luôn được gửi và email nào có thể tắt?',
      'Trung tâm trợ giúp và liên hệ hỗ trợ ở đâu?',
    ],
  },
];
export const AI_QUICK_TOPICS = [
  {
    id: 'topic-1',
    title: 'HomeSpace là gì?',
    desc: 'Tìm hiểu nền tảng và các tính năng chính',
    prompt: 'HomeSpace là gì và có những tính năng nào?',
  },
  {
    id: 'topic-2',
    title: 'Cách đăng tin cho thuê',
    desc: 'Các bước tạo và quản lý tin đăng',
    prompt: 'Chủ nhà đăng tin cho thuê trên HomeSpace như thế nào?',
  },
  {
    id: 'topic-3',
    title: 'Đặt lịch xem nhà',
    desc: 'Tìm hiểu quy trình hẹn xem nhà',
    prompt: 'Làm thế nào để đặt lịch xem nhà trên HomeSpace?',
  },
  {
    id: 'topic-4',
    title: 'Thanh toán & đặt cọc',
    desc: 'Hướng dẫn và xử lý sự cố thanh toán',
    prompt: 'Quy trình thanh toán và đặt cọc trên HomeSpace ra sao?',
  },
  {
    id: 'topic-5',
    title: 'Điều khoản sử dụng',
    desc: 'Quyền và nghĩa vụ khi dùng HomeSpace',
    prompt: 'Các điều khoản sử dụng chính của HomeSpace là gì?',
  },
  {
    id: 'topic-6',
    title: 'Hợp đồng thuê',
    desc: 'Giải thích quy trình và thuật ngữ hợp đồng',
    prompt: 'Quy trình ký hợp đồng thuê trên HomeSpace như thế nào?',
  },
];

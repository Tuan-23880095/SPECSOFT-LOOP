/**
 * Ngân hàng câu hỏi tư vấn. {org}, {client}, {record} được thay theo lĩnh vực của khách.
 * Mỗi phương án có thể mang `evidence` (củng cố một cách hiểu) và/hoặc `record: true`
 * (ghi thành yêu cầu cụ thể trong đặc tả).
 */

export const NEED_QUESTIONS = Object.freeze({
  audience: {
    question: 'Ngoài người trong {org}, {client} có tự vào hệ thống không?',
    options: [
      { label: 'Không, chỉ người trong {org} dùng', evidence: { audience: 'internal' } },
      { label: 'Có, {client} tự vào xem hoặc thao tác', evidence: { audience: 'external' } },
    ],
  },
  priority: {
    question: 'Nếu phiên bản đầu chỉ làm thật tốt một điều, bạn chọn điều nào?',
    options: [
      { label: 'Có sớm để dùng, gọn và ít chi phí', evidence: { priority: 'speed' } },
      { label: 'Số liệu chặt chẽ, không sai, không lộ', evidence: { priority: 'safety' } },
      { label: 'Ai cũng dùng được, không cần hướng dẫn nhiều', evidence: { priority: 'ease' } },
    ],
  },
  motive: {
    question: 'Việc quản lý {record} hiện nay vướng nhất ở đâu?',
    options: [
      { label: 'Ghi chép rải rác ở sổ, Excel, tin nhắn', evidence: { motive: 'paper' } },
      { label: 'Cần số liệu, báo cáo mà không có ngay', evidence: { motive: 'visibility' } },
      { label: '{client} phải chờ, phải hỏi lại nhiều lần', evidence: { motive: 'service' } },
    ],
  },
  device: {
    question: 'Người dùng sẽ mở hệ thống chủ yếu ở đâu?',
    options: [
      { label: 'Điện thoại, lúc đang đi lại', evidence: { device: 'phone' } },
      { label: 'Máy tính, tại chỗ làm việc', evidence: { device: 'desktop' } },
    ],
  },
});

/** Từ mơ hồ hay gặp trong lời khách Việt và câu hỏi để biến nó thành điều đo được. */
export const VAGUE_TERMS = Object.freeze([
  {
    key: 'fast',
    phrases: 'nhanh chóng|nhanh|kịp thời|tức thì',
    question: 'Bạn nói “{term}”. Nhanh theo nghĩa nào?',
    options: [
      { label: 'Bấm là ra kết quả, không quá 2 giây', record: true },
      { label: 'Có phần mềm sớm, trong 1–2 tháng', record: true, evidence: { priority: 'speed' } },
      { label: 'Xong một việc trong vài phút thay vì cả buổi', record: true },
    ],
  },
  {
    key: 'soon',
    phrases: 'càng sớm càng tốt|sớm|gấp',
    question: 'Bạn nói “{term}”. Muộn nhất khi nào phải dùng được?',
    options: [
      { label: 'Trong vòng 1 tháng', record: true, evidence: { priority: 'speed' } },
      { label: 'Trong 1–3 tháng', record: true, evidence: { priority: 'speed' } },
      { label: 'Trên 3 tháng cũng được', record: true },
    ],
  },
  {
    key: 'many',
    phrases: '(?:rất |khá )?nhiều (?:người|khách|đơn|học sinh|giáo viên|nhân viên|bệnh nhân|dữ liệu)|đông (?:khách|người|học sinh|bệnh nhân)|số lượng lớn',
    question: 'Bạn nói “{term}”. Lúc cao điểm khoảng bao nhiêu người dùng cùng lúc?',
    options: [
      { label: 'Dưới 50 người cùng lúc', record: true },
      { label: 'Từ 50 đến 500 người cùng lúc', record: true },
      { label: 'Trên 500 người cùng lúc', record: true },
    ],
  },
  {
    key: 'easy',
    phrases: 'dễ (?:dùng|sử dụng|xài)|thân thiện|đơn giản|tiện lợi|tiện',
    question: 'Bạn nói “{term}”. Dấu hiệu nào cho thấy đã đạt?',
    options: [
      { label: 'Người mới tự làm được trong 5 phút', record: true, evidence: { priority: 'ease' } },
      { label: 'Chữ to, ít nút, hợp người lớn tuổi', record: true, evidence: { priority: 'ease' } },
      { label: 'Việc chính xong trong tối đa 3 lần bấm', record: true, evidence: { priority: 'ease' } },
    ],
  },
  {
    key: 'secure',
    phrases: 'bảo mật|an toàn|chặt chẽ',
    question: 'Bạn nói “{term}”. Điều nào phải có ngay từ bản đầu?',
    options: [
      { label: 'Mỗi vai trò chỉ thấy phần dữ liệu của mình', record: true, evidence: { priority: 'safety' } },
      { label: 'Ghi lại ai đã sửa gì, vào lúc nào', record: true, evidence: { priority: 'safety' } },
      { label: 'Sao lưu mỗi ngày, mất máy vẫn còn dữ liệu', record: true, evidence: { priority: 'safety' } },
    ],
  },
]);

/** Các mục đặc tả cần có mà không suy được từ mong muốn của khách. */
export const SLOTS = Object.freeze({
  legacyData: {
    label: 'Dữ liệu cũ',
    question: 'Dữ liệu cũ về {record} có cần đưa vào hệ thống mới không?',
    options: [
      { label: 'Có, nhập lại từ Excel hoặc sổ cũ', record: true },
      { label: 'Không, bắt đầu với dữ liệu trống', record: true },
    ],
  },
  integration: {
    label: 'Kết nối bên ngoài',
    question: 'Hệ thống có cần nối với công cụ khác không?',
    options: [
      { label: 'Không, chạy độc lập', record: true },
      { label: 'Có, gửi tin qua Zalo, SMS hoặc email', record: true },
      { label: 'Có, nối với phần mềm đang dùng', record: true },
    ],
  },
});

/** Trọng số của từng mục khi tính độ đầy đủ. Đây là giả định của nhóm thiết kế, tổng bằng 1. */
export const COVERAGE_WEIGHTS = Object.freeze({
  audience: 0.2,
  priority: 0.2,
  motive: 0.2,
  device: 0.1,
  scale: 0.1,
  change: 0.1,
  legacyData: 0.05,
  integration: 0.05,
});

/** Câu hỏi gỡ mâu thuẫn, theo id trong NEED_CONFLICTS (tầng Domain). */
export const CONFLICT_QUESTIONS = Object.freeze({
  'safety-free': {
    question: 'Bạn muốn số liệu chặt chẽ nhưng cũng muốn sửa tự do. Khi hai điều này đụng nhau thì sao?',
    options: [
      { label: 'Muốn sửa phải có người duyệt', record: true, evidence: { change: 'approval' } },
      { label: 'Cứ cho sửa, nhưng lưu lại ai sửa và số cũ', record: true },
    ],
  },
  'internal-service': {
    question: 'Bạn muốn phục vụ {client} nhanh hơn, nhưng chỉ người trong {org} dùng hệ thống. Vậy {client} nhận tin bằng cách nào?',
    options: [
      { label: '{client} tự vào hệ thống xem', record: true, evidence: { audience: 'external' } },
      { label: 'Nhân viên thao tác, hệ thống tự gửi tin', record: true },
    ],
  },
  'speed-multi': {
    question: 'Bạn muốn có sớm nhưng lại dùng cho nhiều nơi. Bản đầu nên làm thế nào?',
    options: [
      { label: 'Làm cho một nơi trước, chạy ổn rồi mở rộng', record: true },
      { label: 'Phải đủ các nơi ngay từ đầu', record: true },
    ],
  },
});

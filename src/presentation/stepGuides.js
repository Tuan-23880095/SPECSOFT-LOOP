/** Lời dẫn hiển thị cho từng bước. Tên bước lấy từ StepFactory, không lặp lại ở đây. */
export const STEP_GUIDES = Object.freeze({
  1: {
    icon: 'bulb',
    subtitle: 'Nhập ý tưởng, xem hệ thống hiểu thế nào và xác nhận ba điểm trước khi đi tiếp.',
    hint: 'Bạn có thể sửa trực tiếp nội dung hệ thống hiểu nếu thấy chưa đúng.',
  },
  2: {
    icon: 'users',
    subtitle: 'So sánh các nhóm người dùng để chọn đúng vai trò cho phiên bản đầu.',
    hint: 'Mỗi vai trò nên có ít nhất một việc mà vai trò khác không được làm.',
  },
  3: {
    icon: 'layers',
    subtitle: 'So sánh các nhóm chức năng và chọn phần lõi cần có trước.',
    hint: 'Chức năng tốt cho bản đầu là chức năng kiểm thử được và có người dùng ngay.',
  },
  4: {
    icon: 'scale',
    subtitle: 'Chốt quy tắc nghiệp vụ dễ gây tranh cãi nhất trước khi thiết kế.',
    hint: 'Một quy tắc rõ phải nói được ai làm, khi nào được làm và điều gì bị cấm.',
  },
  5: {
    icon: 'table',
    subtitle: 'Đối sánh các kiến trúc theo quy mô, điểm mạnh và cái giá phải trả.',
    hint: 'Kiến trúc nên xuất phát từ quy mô và nhóm phát triển, không phải từ xu hướng.',
  },
  6: {
    icon: 'doc',
    subtitle: 'Chọn mức chi tiết để hệ thống sinh Use Case, API, màn hình, bảng rủi ro và test case.',
    hint: 'Càng nhiều tiêu chí chấp nhận cụ thể thì AI Judge phản biện càng sát.',
  },
  7: {
    icon: 'shield',
    subtitle: 'Năm AI Judge rà soát độc lập và chỉ ra chỗ còn thiếu trong bản đặc tả.',
    hint: 'Xử lý hết vấn đề mức cao trước khi sang bước hoàn thiện.',
  },
  8: {
    icon: 'check',
    subtitle: 'Kiểm tra lần cuối rồi xuất bản đặc tả để bàn giao.',
    hint: 'Tải file .md để giữ một bản ngoài trình duyệt này.',
  },
});

export const CONFIDENCE_LABELS = Object.freeze({ LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao' });
export const SEVERITY_LABELS = Object.freeze({ HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' });

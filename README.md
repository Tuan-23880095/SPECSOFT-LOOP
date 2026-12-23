# SPECSOFT LOOP
**Hệ thống AI hỗ trợ xây dựng và hoàn thiện đặc tả phần mềm**

## 1. Kiến trúc & Áp dụng Kiến thức Môn học
Xem chi tiết tại [docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md](./docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md):
- **Kiến trúc:** Modular Monolith theo Clean Architecture (`domain` → `application` → `infrastructure` → `presentation`).
- **SOLID:** `IStepHandler`, `IAIJudge`, `ILLMProvider`, `ISpecRepository`, `ISpecExporter` với Dependency Injection vào `SpecLoopOrchestrator`.
- **Design Patterns:** Strategy (5 AI Judges, LLM Providers & 4 cách chọn câu hỏi tư vấn), State (8 bước), Repository, Factory/Registry, Observer (`EventBus`).
- **Dự đoán mong muốn khách:** đọc lời khách, cập nhật xác suất theo Bayes, chọn câu hỏi kế tiếp và đề xuất phương án phù hợp (mục 8 tài liệu thiết kế).
- **Đặc tả sinh ra gồm:** quy tắc nghiệp vụ có ngoại lệ và cách xử lý khi vi phạm, luồng ngoại lệ của Use Case, kiến trúc theo thành phần, đánh giá rủi ro, test case và bảng đối chiếu yêu cầu với test case.
- **Rủi ro, test case và kết quả kiểm thử của chính đồ án:** mục 10 và 11 tài liệu thiết kế.

## 2. Chạy kiểm thử tự động
Yêu cầu Node.js >= 20:
```bash
npm test
```

## 3. Chạy Web cục bộ & Deploy Hostinger
- **Localhost:** Chạy bất kỳ static server nào trong thư mục dự án, ví dụ:
  ```bash
  npx serve .
  ```
- **Hostinger Git Auto-deploy:** Kéo thẳng nhánh `main` của repo `Tuan-23880095/SPECSOFT-LOOP` về thư mục web gốc (không cần build step, hoạt động ngay ở chế độ Demo Mode hoặc kết nối Gemini / Ollama / OpenAI API).

## API key

- Nhập ở menu **AI** góc phải trên. Mặc định key còn khi tải lại trang và mất khi đóng thẻ (`sessionStorage`). Chọn **Nhớ key trên máy này** để lưu lâu dài (`localStorage`), bấm **Xóa key đã lưu** để xóa.
- Với nguồn Gemini, OpenAI và Ollama, key chỉ gửi thẳng tới nhà cung cấp AI đang chọn, không qua máy chủ của web. Mỗi nguồn AI giữ key riêng. Key nằm trong trình duyệt ở dạng chữ thường nên không dùng tính năng nhớ trên máy chung.
- Khi AI không trả lời được, web báo lý do và dùng câu trả lời Demo cho phần đó.

## Gemini dùng chung (key trong `.env` trên máy chủ)

Người có mã truy cập chọn **Gemini dùng chung** ở menu **AI** và nhập mã, không cần API key riêng. Trình duyệt gọi `api/gemini.php`; file này đọc key từ `.env` rồi gọi Gemini. Người không có mã vẫn dùng Demo.

1. Tạo thư mục `specsoft-loop-data` cạnh `public_html` ngoài cùng của tên miền, tức là ngoài vùng web truy cập được.
2. Chép `.env.example` vào đó thành `.env`, rồi điền `GEMINI_API_KEY` và `ACCESS_CODE`.

- `.env` thật không đưa vào Git và không đặt trong thư mục mã nguồn.
- Máy chủ chỉ nhận các nhiệm vụ của SPECSOFT LOOP, cố định một mô hình, giới hạn độ dài và tổng số lượt mỗi ngày (`DAILY_LIMIT`).
- Đổi `ACCESS_CODE` là mã cũ hết hiệu lực ngay.
- Kiểm thử phần máy chủ: `npm run test:server` (cần PHP >= 8.1).

## Lịch sử dùng ứng dụng (cơ sở dữ liệu trên máy chủ)

Mỗi lần dự án thay đổi, trình duyệt gửi một bản tới `api/projects.php`, lưu vào SQLite ở `specsoft-loop-data/du-an.sqlite`, ngoài vùng web. Người dùng vẫn mở lại dự án của mình từ trình duyệt.

Chủ trang xem tất cả dự án ở `#lich-su-dung` (liên kết trong trang Trợ giúp) bằng `OWNER_CODE` trong `.env`. Mã này phải khác `ACCESS_CODE`; mã dùng chung không xem được lịch sử. Không lưu địa chỉ IP hay API key.

Giới hạn để không bị làm đầy ổ đĩa: 1 MB mỗi dự án, 300 dự án mới mỗi ngày, tổng 500 MB.

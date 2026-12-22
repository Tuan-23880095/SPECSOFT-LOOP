# SPECSOFT LOOP
**Hệ thống AI hỗ trợ xây dựng và hoàn thiện đặc tả phần mềm**

## 1. Kiến trúc & Áp dụng Kiến thức Môn học
Xem chi tiết tại [docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md](./docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md):
- **Kiến trúc:** Modular Monolith theo Clean Architecture (`domain` → `application` → `infrastructure` → `presentation`).
- **SOLID:** `IStepHandler`, `IAIJudge`, `ILLMProvider`, `ISpecRepository`, `ISpecExporter` với Dependency Injection vào `SpecLoopOrchestrator`.
- **Design Patterns:** Strategy (5 AI Judges, LLM Providers & 4 cách chọn câu hỏi tư vấn), State (8 bước), Repository, Factory/Registry, Observer (`EventBus`).
- **Dự đoán mong muốn khách:** đọc lời khách, cập nhật xác suất theo Bayes, chọn câu hỏi kế tiếp và đề xuất phương án phù hợp (mục 8 tài liệu thiết kế).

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
- Key chỉ gửi thẳng tới nhà cung cấp AI đang chọn, không qua máy chủ của web. Mỗi nguồn AI giữ key riêng. Key nằm trong trình duyệt ở dạng chữ thường nên không dùng tính năng nhớ trên máy chung.
- Khi AI không trả lời được, web báo lý do và dùng câu trả lời Demo cho phần đó.

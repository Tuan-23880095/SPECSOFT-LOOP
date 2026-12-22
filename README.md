# SPECSOFT LOOP
**Hệ thống AI hỗ trợ xây dựng và hoàn thiện đặc tả phần mềm**

## 1. Kiến trúc & Áp dụng Kiến thức Môn học
Xem chi tiết tại [docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md](./docs/THIET_KE_KIEN_TRUC_SPECSOFT_LOOP.md):
- **Kiến trúc:** Modular Monolith theo Clean Architecture (`domain` → `application` → `infrastructure` → `presentation`).
- **SOLID:** `IStepHandler`, `IAIJudge`, `ILLMProvider`, `ISpecRepository`, `ISpecExporter` với Dependency Injection vào `SpecLoopOrchestrator`.
- **Design Patterns:** Strategy (5 AI Judges & LLM Providers), State (8 bước), Repository, Factory/Registry, Observer (`EventBus`).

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

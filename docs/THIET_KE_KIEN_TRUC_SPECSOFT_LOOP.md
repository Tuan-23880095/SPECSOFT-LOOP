# TÀI LIỆU THIẾT KẾ KIẾN TRÚC PHẦN MỀM — SPECSOFT LOOP
**Đề tài:** Hệ thống AI hỗ trợ xây dựng và hoàn thiện đặc tả phần mềm  
**Môn học:** Thiết kế phần mềm (HK1 2026–2027)

---

## 1. Kiến trúc phần mềm (Software Architecture)

### 1.1. Kiến trúc lựa chọn: **Modular Monolith theo hướng Clean Architecture**
Thay vì chọn Microservices gây phức tạp vận hành không cần thiết cho quy mô đồ án, hệ thống áp dụng **Modular Monolith** phân tách thành 4 tầng (layers) theo **Dependency Rule** (tầng ngoài phụ thuộc tầng trong, tầng Domain không phụ thuộc framework hay CSDL):

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Presentation Layer (Web UI + REST/SSE API Controllers)   │
├─────────────────────────────────────────────────────────────┤
│ 2. Application Layer (Use Cases / SpecLoopOrchestrator)     │
├─────────────────────────────────────────────────────────────┤
│ 3. Domain Layer (Entities, Value Objects, Interfaces:       │
│    IAIJudge, IStepHandler, ILLMProvider, ISpecRepository)   │
├─────────────────────────────────────────────────────────────┤
│ 4. Infrastructure Layer (SQLite/PostgreSQL Repo,            │
│    OpenAI/Gemini/Ollama/Mock LLM Adapters, Markdown Export) │
└─────────────────────────────────────────────────────────────┘
```

### 1.1b. Tổ chức tầng Presentation
- `AppController`: nối view với `SpecLoopOrchestrator`, điều hướng 4 trang (Trang chủ, Dự án, Lịch sử phiên bản, Trợ giúp), không chứa quy tắc nghiệp vụ.
- `views/WorkspaceView`: màn hình ba cột của từng bước (bối cảnh, phân tích hoặc đối sánh, câu hỏi cần xác nhận) và thanh tóm tắt vòng.
- `views/QuestionForm`, `JudgePanel`, `SpecView`, `LibraryViews`: mỗi view một trách nhiệm hiển thị.
- `dom.js`: tạo phần tử bằng text node, nên nội dung từ người dùng hay AI không bị hiểu thành HTML.

### 1.1c. Hình minh họa cho khách hàng
Hình được vẽ lại từ `SpecDocument` sau mỗi quyết định, chạy hoàn toàn trên trình duyệt, không gọi AI:

`SpecDocument` → `IIllustrator` (Application) → `Scene` (Domain, chỉ là dữ liệu nét vẽ) → `SvgSceneRenderer` (Infrastructure) → `IllustrationPanel` (Presentation)

| Hình | Dữ liệu dùng | Có từ bước |
| :--- | :--- | :---: |
| Bức tranh tổng thể | scope, actors, features, keyProblems | 1 |
| Phác thảo màn hình | features, sau bước 6 là uiScreens | 3 |
| Quy tắc xử lý | businessRules | 4 |
| Bên trong hệ thống | architectureChoice, dataStorageChoice | 5 |
| Ai làm việc gì (sơ đồ Use Case) | useCases, actors | 6 |
| Từng bước sử dụng | useCases.mainFlow | 6 |

- Phần chưa chốt được vẽ nét đứt kèm chữ "Chưa chốt", không tự điền.
- **Strategy + Registry**: mỗi loại hình là một `IIllustrator`; thêm hình mới chỉ cần đăng ký vào `IllustrationRegistry` (OCP).
- **Builder**: `SceneBuilder` dựng hình từ khối quen thuộc (hộp, người, mũi tên) và tự ngắt dòng chữ.
- Quy tắc nghiệp vụ được nhận dạng theo từ khóa (chờ duyệt, bị khóa, sửa tự do); câu không khớp mẫu nào thì chỉ hiện nguyên văn.

Bước 1 có thêm `IdeaAnalyzer` (tầng Application): hệ thống nói lại cách hiểu ý tưởng để người dùng xác nhận hoặc sửa trước khi vào vòng hỏi đáp.

### 1.1d. Gemini dùng chung qua máy chủ

`ServerGeminiProvider` là một `ILLMProvider` nữa, nên Domain và Application không đổi. Trình duyệt gửi mã truy cập tới `api/gemini.php`; `GeminiGateway` kiểm tra mã, nhiệm vụ, độ dài và số lượt trong ngày, rồi mới gọi Google bằng key trong `.env` đặt ngoài thư mục web. Hàm gửi mạng được truyền vào `GeminiGateway`, nên kiểm thử được mà không cần key.

### 1.1e. Lưu dự án trên máy chủ

`ArchivedSpecRepository` (Decorator Pattern) bọc `ISpecRepository` của trình duyệt: lưu như cũ rồi gửi thêm một bản tới `api/projects.php`. `ProjectStore` giữ bảng `projects` trong SQLite, gồm cột thường để liệt kê và cột `session_json` để mở lại toàn bộ (SQL + JSON Document, mục 3). `ProjectArchive` cho phép mọi người gửi lên nhưng chỉ đọc được khi có `OWNER_CODE`.

### 1.2. Lý do lựa chọn (phù hợp ngữ cảnh)
- **Phù hợp quy mô & đội ngũ**: Triển khai đơn giản trên 1 tiến trình web, dễ debug và demo vấn đáp, nhưng vẫn tách biệt rõ module (`clarification`, `spec_builder`, `ai_judges`, `export`).
- **Tính tiến hóa cao**: Có thể thay thế LLM (từ Mock → Ollama local `qwen3.6:27b` → Gemini/OpenAI API) hoặc thay CSDL (SQLite → PostgreSQL) mà **không sửa một dòng code nào ở tầng Domain/Application**.

---

## 2. Phân tích & Thiết kế Hệ thống (UML)

### 2.1. Sơ đồ Use Case (Use Case Diagram)

```mermaid
flowchart LR
    User(["Người dùng"])
    LLM(["Hệ thống AI / LLM"])

    subgraph SpecSoftLoop["Hệ thống SPECSOFT LOOP"]
        UC1["UC01: Nhập ý tưởng phần mềm ban đầu"]
        UC2["UC02: Trả lời câu hỏi & chọn phương án (A/B/C/D)"]
        UC3["UC03: Xem & chỉnh sửa trực tiếp bản đặc tả (Live Spec)"]
        UC4["UC04: Chạy kiểm tra phản biện (5 AI Judges)"]
        UC5["UC05: Xử lý cảnh báo & lặp lại kiểm tra"]
        UC6["UC06: Xác nhận & xuất bản đặc tả hoàn chỉnh"]
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6

    UC2 -.->|gọi sinh câu hỏi/quy tắc| LLM
    UC4 -.->|gọi đánh giá độc lập| LLM
```

### 2.2. Sơ đồ Lớp (Class Diagram)

```mermaid
classDiagram
    class SpecSession {
        +UUID id
        +String rawIdea
        +int currentStep
        +SessionStatus status
        +SpecDocument document
        +List~Decision~ decisions
        +List~JudgeIssue~ openIssues
        +applyDecision(Decision d)
        +updateIssues(List~JudgeIssue~ issues)
    }

    class SpecDocument {
        +String scope
        +List~String~ actors
        +List~String~ features
        +List~BusinessRule~ businessRules
        +String architectureChoice
        +List~UseCaseSpec~ useCases
        +String dataModelSummary
        +toMarkdown() String
    }

    class IStepHandler {
        <<interface>>
        +int stepNumber
        +generatePrompt(SpecSession session, ILLMProvider llm) QuestionPrompt
        +applyAnswer(SpecSession session, UserAnswer ans, ILLMProvider llm) void
    }

    class IAIJudge {
        <<interface>>
        +String judgeName
        +evaluate(SpecDocument doc, ILLMProvider llm) List~JudgeIssue~
    }

    class RequirementJudge
    class ArchitectureJudge
    class SecurityJudge
    class TestingJudge
    class FeasibilityJudge

    class ILLMProvider {
        <<interface>>
        +completeStructured(String systemPrompt, String userPrompt, Schema schema) JSON
    }

    class ISpecRepository {
        <<interface>>
        +save(SpecSession session) void
        +findById(UUID id) SpecSession
    }

    class SpecLoopOrchestrator {
        -ISpecRepository repo
        -ILLMProvider llm
        -Map~int, IStepHandler~ steps
        -List~IAIJudge~ judges
        +startSession(String idea) SpecSession
        +submitAnswer(UUID sessionId, UserAnswer ans) StepResult
        +runJudges(UUID sessionId) JudgeReport
        +finalizeSpec(UUID sessionId) String
    }

    SpecSession *-- SpecDocument
    IAIJudge <|.. RequirementJudge
    IAIJudge <|.. ArchitectureJudge
    IAIJudge <|.. SecurityJudge
    IAIJudge <|.. TestingJudge
    IAIJudge <|.. FeasibilityJudge
    SpecLoopOrchestrator --> ISpecRepository
    SpecLoopOrchestrator --> ILLMProvider
    SpecLoopOrchestrator --> IStepHandler
    SpecLoopOrchestrator --> IAIJudge
```

### 2.3. Sơ đồ Tuần tự (Sequence Diagram — Vòng lặp hỏi-đáp & AI Judge)

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant UI as Web UI
    participant Orc as SpecLoopOrchestrator
    participant Step as StepHandler (1..8)
    participant LLM as ILLMProvider
    participant Judge as 5 AI Judges
    participant Repo as ISpecRepository

    U->>UI: Chọn phương án B (hoặc D. Phương án khác)
    UI->>Orc: submitAnswer(sessionId, answer)
    Orc->>Repo: findById(sessionId)
    Orc->>Step: applyAnswer(session, answer, llm)
    Step->>LLM: Chuẩn hóa thành Quy tắc nghiệp vụ / Spec
    LLM-->>Step: BusinessRule / SpecUpdate
    Step-->>Orc: Cập nhật SpecDocument (Live Spec)
    Orc->>Repo: save(session)
    Orc-->>UI: Trả về Spec mới + Câu hỏi bước tiếp theo

    U->>UI: Nhấn "Kiểm tra & Phản biện" (Bước 7)
    UI->>Orc: runJudges(sessionId)
    loop Với mỗi Judge trong 5 AI Judges
        Orc->>Judge: evaluate(session.document, llm)
        Judge->>LLM: Phân tích theo tiêu chí riêng
        LLM-->>Judge: Danh sách vấn đề (JudgeIssue)
    end
    Orc->>Repo: save(session)
    Orc-->>UI: Hiển thị vấn đề để người dùng sửa & kiểm tra lại
```

---

## 3. Thiết kế Lưu trữ Dữ liệu (SQL + JSON Document)

Vận dụng nguyên tắc **chọn giải pháp lưu trữ phù hợp ngữ cảnh** (kết hợp **SQL** và **Document/JSON**):
- **Dữ liệu có cấu trúc cố định (SQL — SQLite/PostgreSQL)**:
  - Bảng `spec_sessions(id, raw_idea, current_step, status, created_at, updated_at)`
  - Bảng `decisions(id, session_id, step_number, question, selected_option, custom_text, created_at)`
  - Bảng `judge_issues(id, session_id, judge_name, severity, description, suggestion, status)`
  - Bảng `spec_versions(session_id, number, label, document_json, decision_count, created_at)`: ảnh chụp bản đặc tả sau mỗi lần thay đổi, phục vụ trang Lịch sử phiên bản
  - *Ưu điểm*: Truy vấn lịch sử, lọc theo trạng thái `status`, đảm bảo toàn vẹn khóa ngoại `session_id`.
- **Dữ liệu bán cấu trúc thay đổi linh hoạt (JSON Document)**:
  - Cột `spec_document_json` lưu toàn bộ cấu trúc lồng nhau của `SpecDocument` (actors, features, business rules, use cases, APIs, data model).
  - *Ưu điểm*: Mỗi loại phần mềm (quản lý học sinh, thương mại điện tử, đặt lịch phòng khám...) có cấu trúc đặc tả chi tiết khác nhau, lưu dạng JSON tránh phải sửa schema SQL liên tục.

---

## 4. Chứng minh áp dụng Nguyên lý SOLID

| Nguyên lý | Áp dụng cụ thể trong hệ thống | Lợi ích thực tế |
| :--- | :--- | :--- |
| **S — Single Responsibility** | Tách riêng `SpecLoopOrchestrator` (điều phối luồng), từng `StepHandler` (xử lý 1 bước trong 8 bước), từng `AIJudge` (đánh giá 1 khía cạnh), và `MarkdownExporter` (xuất file). | Sửa prompt của *Security Judge* không ảnh hưởng đến *Requirement Judge* hay logic lưu DB. |
| **O — Open/Closed** | Định nghĩa interface `IAIJudge` và `IStepHandler`. `SpecLoopOrchestrator` duyệt qua danh sách `List<IAIJudge>`. | Muốn thêm *Performance Judge* (Judge thứ 6) chỉ cần tạo class mới implement `IAIJudge` và đăng ký vào danh sách, **không sửa code Orchestrator**. |
| **L — Liskov Substitution** | Mọi implementation của `ILLMProvider` (`GeminiProvider`, `OllamaProvider`, `MockProvider`) và `IAIJudge` đều tuân thủ đúng contract đầu vào/ra (structured JSON). | Có thể thay `OllamaProvider` (local) bằng `GeminiProvider` (cloud) hoặc `MockProvider` (khi chạy unit test) mà hệ thống vẫn chạy đúng. |
| **I — Interface Segregation** | Tách nhỏ các interface theo vai trò: `ISpecRepository` (lưu/đọc phiên), `ILLMProvider` (gọi AI), `ISpecExporter` (xuất Markdown/HTML), thay vì 1 interface khổng lồ. | `AIJudge` chỉ phụ thuộc `ILLMProvider`, không phải biết về DB hay Exporter. |
| **D — Dependency Inversion** | Tầng Application (`SpecLoopOrchestrator`) chỉ phụ thuộc vào abstraction (`ISpecRepository`, `ILLMProvider`, `IAIJudge`), nhận qua **Dependency Injection**. | Dễ dàng mock toàn bộ tầng Infrastructure khi kiểm thử tự động. |

---

## 5. Chứng minh áp dụng Design Patterns

1. **Strategy Pattern** (`IAIJudge` & `ILLMProvider`):
   - Mỗi trong 5 **AI Judge** (`RequirementJudge`, `ArchitectureJudge`, `SecurityJudge`, `TestingJudge`, `FeasibilityJudge`) là một chiến lược đánh giá độc lập trên cùng một `SpecDocument`.
   - Tương tự, `ILLMProvider` đóng gói chiến lược gọi AI (Ollama / Gemini / OpenAI / Mock Fallback).
2. **State Pattern** (`IStepHandler` cho quy trình 8 bước):
   - Mỗi bước (1 → 8) là một trạng thái có hành vi riêng (`generatePrompt`, `applyAnswer`, điều kiện chuyển bước tiếp theo). Giúp kiểm soát chặt chẽ vòng đời từ ý tưởng mơ hồ → đặc tả hoàn chỉnh.
3. **Repository Pattern** (`ISpecRepository`):
   - Tách biệt logic nghiệp vụ khỏi câu lệnh SQL/ORM.
4. **Factory / Registry Pattern** (`JudgeRegistry`, `StepFactory`):
   - Khởi tạo và cung cấp tập hợp các Judge / Step theo cấu hình mà không hard-code `if/else` rải rác.
5. **Observer Pattern** (Live Spec & Audit Log):
   - Mỗi khi `SpecSession.applyDecision()` thành công, hệ thống phát sự kiện cập nhật giao diện **Live Spec** và ghi nhật ký quyết định.

---

## 6. Chiến lược Kiểm thử Phần mềm (Testing Strategy)

1. **Unit Test**:
   - Kiểm tra từng `StepHandler` (chọn `A/B/C` hoặc nhập `D. Phương án khác` đều cập nhật đúng `SpecDocument`).
   - Kiểm tra từng `AIJudge` với `MockLLMProvider` để xác minh phát hiện đúng các lỗi thiếu/mâu thuẫn/bảo mật.
   - Kiểm tra `SpecDocument.toMarkdown()` xuất đúng định dạng.
2. **Integration Test**:
   - Kiểm thử trọn vẹn vòng lặp 8 bước → chạy 5 AI Judge → phát hiện lỗi → sửa lỗi → chạy lại Judge → xuất bản đặc tả.
3. **Server Test** (`npm run test:server`): kiểm tra `GeminiGateway` với hàm gửi giả: mã truy cập, giới hạn lượt, từ chối yêu cầu lạ, không lộ key.
4. **Contract / Smoke Test**:
   - Kiểm thử kết nối thực tế với `ILLMProvider` (Ollama/API) và fallback khi LLM trả JSON lỗi.

---

## 7. Đối chiếu & Kế thừa từ các hệ thống mã nguồn mở tham khảo (`references/`)

Để đảm bảo thiết kế của **SPECSOFT LOOP** bám sát thực tiễn công nghiệp (Spec-Driven Development) và tránh các lỗi phổ biến khi tích hợp LLM, kiến trúc trên đã tổng hợp và kế thừa có chọn lọc từ 5 repository mã nguồn mở:

| Repository tham khảo | Cơ chế / Ý tưởng nổi bật | Kế thừa vào thiết kế SPECSOFT LOOP |
| :--- | :--- | :--- |
| **`github/spec-kit`** (~156.4k ⭐) | Tách biệt `templates/`, `workflows/`, và phân lớp kiểm thử `unit / contract / integration`. | Chuẩn hóa đầu ra `SpecDocument.toMarkdown()` theo template cố định; tổ chức bộ test 3 lớp (`unit`, `contract`, `integration`). |
| **`gokulrajaram/ProductSpec`** (325 ⭐) | Gắn mã định danh cho từng hạng mục (`AC-`, `SM-`) và lưu **Decision Trace**; tách phần máy đọc (structured) khỏi phần người đọc. | Gắn ID (`UC-01`, `BR-01`, `AC-01`) trong `SpecDocument` (JSON) và lưu bảng `decisions` để truy vết chính xác nguồn gốc từng quy tắc. |
| **`nurettincoban/ai-prd-workflow`** (321 ⭐) | Quy trình từng bước nối tiếp nhau và kỹ thuật **planted problems (`evals/`)** cài sẵn lỗi để kiểm chứng AI kiểm tra chéo. | Thiết kế quy trình 8 bước (`IStepHandler`) và xây dựng kịch bản kiểm thử **planted problems** để chứng minh 5 AI Judge phát hiện được lỗi thiếu/mâu thuẫn/bảo mật. |
| **`OpenSQZ/GTPlanner`** (317 ⭐) | Triết lý **Determinism & Composability** (Context Engineering) kết hợp Web UI cho người dùng nhập ý tưởng tự nhiên. | Tách lõi xử lý Python (`Application/Domain`) độc lập với Web UI, ép kiểu đầu ra LLM về Structured JSON để loại bỏ sự mơ hồ. |
| **`pche-broken-artist/forge-of-thought`** (17 ⭐) | Triết lý **"It proposes; you decide"** và các **critic lenses** phản biện độc lập không đọc lịch sử chat trước đó. | Giao diện hỏi–đáp trắc nghiệm (`A/B/C/D. Phương án khác`) để người dùng chốt quyết định; 5 **AI Judge** chỉ nhận `SpecDocument` hiện tại để phản biện khách quan. |


---

## 8. Dự đoán mong muốn khách hàng và chọn câu hỏi kế tiếp

### 8.1. Vòng xử lý
1. **Đọc tín hiệu** từ lời khách (`extract_signals`): khía cạnh, cách hiểu, độ mạnh và cụm từ trích nguyên văn. Trích dẫn không có thật trong lời khách bị loại, nên AI không tự thêm ý được.
2. **Cập nhật xác suất** cho từng cách hiểu theo định lý Bayes (`NeedProfile`). Sáu khía cạnh: người sử dụng, ưu tiên lớn nhất, điều muốn thay đổi, nơi sử dụng, quy mô, cách sửa dữ liệu đã chốt.
3. **Chọn câu hỏi kế tiếp** bằng bốn chiến lược luân phiên (`RotatingConductor`), tối đa 4 câu, khách bỏ qua lúc nào cũng được.
4. **Tư vấn phương án**: mỗi bước, phương án nào khớp với mong muốn hơn thì được đề xuất, kèm lý do (`NeedAdvisor.advise`).
5. **Khách sửa lại** bất kỳ dự đoán nào. Lời xác nhận của khách luôn thắng dự đoán. Bản đặc tả tách riêng ba nhóm: khách đã xác nhận, khách đã nói rõ, hệ thống dự đoán.

### 8.2. Công thức và ví dụ tính tay
- Cập nhật: `P(h | e) ∝ P(h) × P(e | h)`. Ban đầu ba cách hiểu đều 1/3. Lời "app" là tín hiệu vừa, khả dĩ gấp 3 lần nếu cách hiểu đó đúng. Với khía cạnh ba cách hiểu: `3 / (3 + 1 + 1) = 60%`; với hai cách hiểu: `3 / (3 + 1) = 75%`.
- Độ bất định: `H = −Σ p·log₂p`. Information Gain của một câu hỏi: `IG = H(hiện tại) − Σ P(trả lời) × H(sau khi trả lời)`.
- Độ khớp của phương án: trung bình xác suất các mong muốn mà nó phục vụ.

**Các con số giả định, chưa đo từ khách thật:** xác suất ban đầu chia đều; tín hiệu mạnh/vừa/yếu nhân 6/3/1,5 lần; câu trả lời trực tiếp đúng ý khách 85%; trọng số độ phủ. Các tín hiệu được coi là độc lập (naive Bayes) nên xác suất có thể bị phóng đại; vì vậy giao diện không hiện quá 95% khi khách chưa xác nhận.

### 8.3. Bốn chiến lược hỏi (Strategy Pattern, `IQuestionStrategy`)

| Chiến lược | Hỏi khi nào | Học ý tưởng từ |
| :--- | :--- | :--- |
| `ConflictStrategy` | Lời khách có hai ý trái nhau hoặc khó cùng đúng | [RequireCEG](https://github.com/HarrisClover/RequireCEG): tự soát lại yêu cầu bằng đồ thị nhân quả. Ở đây chỉ dùng danh sách cặp mâu thuẫn, không dựng đồ thị |
| `CoverageStrategy` | Đặc tả còn mục trống, hỏi mục có trọng số cao nhất | [PMAgent](https://github.com/Tomato-love-potato/PMAgent): điểm đầy đủ có trọng số; [OntoAgent](https://github.com/jdm4pku/OntoAgent): đi theo cây khái niệm, không hỏi lại nút đã rõ |
| `VagueTermStrategy` | Khách dùng từ như "nhanh", "dễ dùng" mà chưa có con số | [Elicta](https://github.com/bowen31337/Elicta): từ điển mơ hồ soạn riêng cho từng ngôn ngữ, hỏi lại bằng đúng từ của khách |
| `InformationGainStrategy` | Còn khía cạnh phân vân, chọn câu giảm bất định nhiều nhất | [UoT](https://github.com/zhiyuanhubj/UoT), [LearningToAsk](https://github.com/dmazzaccara/LearningToAsk), [BED-LLM](https://arxiv.org/abs/2508.21184) |

Chiến lược xếp theo mức cấp thiết như bảng trên. Chiến lược vừa hỏi phải nhường lượt nếu chiến lược khác cũng có câu đáng hỏi. Muốn thêm cách hỏi thứ năm chỉ cần viết lớp mới và truyền vào `RotatingConductor` (Open/Closed).

**Khác bản gốc:** UoT dựng cây nhiều lượt hỏi–đáp; ở đây các khía cạnh được coi là độc lập nên chỉ xét một lượt. LearningToAsk huấn luyện mô hình; ở đây chỉ dùng công thức Information Gain. Toàn bộ mã được viết lại bằng JavaScript, không chép từ các repo trên: UoT, LearningToAsk và OntoAgent không có file giấy phép; Elicta là MIT; PMAgent và RequireCEG là Apache-2.0.

### 8.4. Kiểm chứng bằng khách hàng giả lập
Cách đánh giá học từ [ReqElicitGym](https://arxiv.org/abs/2602.18306): khách giấu sẵn yêu cầu, đo xem người hỏi khơi ra được bao nhiêu và sớm đến đâu (TKQR). Có 12 khách, mỗi khách chạy 100 lần, bấm nhầm 15%. Chạy lại: `node --test tests/evals/question_strategies.test.js`.

| Tối đa | Cách hỏi | Đoán đúng mong muốn | Khơi ra điều còn giấu | TKQR | Từ mơ hồ được làm rõ |
| :---: | :--- | :---: | :---: | :---: | :---: |
| 0 câu | Chỉ đọc lời mở đầu | 39,6% | 0% | – | 0% |
| 2 câu | Bộ câu cố định | 66,5% | 21,5% | 0,551 | 0% |
| 2 câu | Chỉ Information Gain | 61,8% | 20,0% | 0,505 | 0% |
| 2 câu | Chỉ độ phủ | **77,7%** | **39,4%** | **0,847** | 0% |
| 2 câu | Luân phiên | 70,0% | 36,7% | 0,814 | **100%** |
| 4 câu | Bộ câu cố định | 90,7% | 45,8% | 0,562 | 0% |
| 4 câu | Chỉ Information Gain | 91,8% | 43,7% | 0,566 | 0% |
| 4 câu | Chỉ độ phủ | **92,8%** | **69,4%** | **0,870** | 0% |
| 4 câu | Luân phiên | 90,7% | 65,8% | 0,782 | **100%** |

**Đọc kết quả:**
- Luân phiên hơn bộ câu cố định ở số điều khơi ra và ở lúc chỉ được hỏi 2 câu. Ở 4 câu, hai cách đoán đúng ngang nhau.
- Chỉ dùng độ phủ thì đoán đúng cao hơn luân phiên một chút. Luân phiên đổi phần đó lấy việc biến từ mơ hồ thành mốc kiểm thử được.
- Information Gain đứng một mình thua bộ câu cố định khi chỉ có 2 câu, vì nó hay hỏi lại điều đã đoán gần đúng. Do đó độ phủ được xếp trước Information Gain.

**Giới hạn:** nhóm tự soạn 12 khách này, và thứ tự chiến lược cũng được chọn trên chính 12 khách đó, nên số liệu chỉ để so sánh các cách với nhau, không phải độ chính xác với khách thật. Muốn kết luận chắc hơn cần thử với người thật hoặc lời khách do người khác viết.

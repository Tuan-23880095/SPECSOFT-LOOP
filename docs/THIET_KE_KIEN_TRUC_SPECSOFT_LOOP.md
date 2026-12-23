# TÀI LIỆU THIẾT KẾ KIẾN TRÚC PHẦN MỀM — SPECSOFT LOOP
**Đề tài:** Hệ thống AI hỗ trợ xây dựng và hoàn thiện đặc tả phần mềm  
**Môn học:** Thiết kế phần mềm (HK1 2026–2027)

---

## 1. Kiến trúc phần mềm (Software Architecture)

### 1.1. Kiến trúc lựa chọn: **Modular Monolith theo hướng Clean Architecture**
Thay vì chọn Microservices gây phức tạp vận hành không cần thiết cho quy mô đồ án, hệ thống áp dụng **Modular Monolith** phân tách thành 4 tầng (layers) theo **Dependency Rule** (tầng ngoài phụ thuộc tầng trong, tầng Domain không phụ thuộc framework hay CSDL):

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Presentation Layer (AppController, views, dom.js)        │
├─────────────────────────────────────────────────────────────┤
│ 2. Application Layer (Use Cases / SpecLoopOrchestrator)     │
├─────────────────────────────────────────────────────────────┤
│ 3. Domain Layer (Entities, Value Objects, Interfaces:       │
│    IAIJudge, IStepHandler, ILLMProvider, ISpecRepository)   │
├─────────────────────────────────────────────────────────────┤
│ 4. Infrastructure Layer (LocalStorage/InMemory Repo, SVG,   │
│    Demo/Gemini/Ollama/OpenAI Adapters, Markdown Export)     │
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
- **Phù hợp quy mô & đội ngũ**: Trang web là các file tĩnh, phần máy chủ chỉ có vài file PHP, dễ debug và demo vấn đáp, nhưng vẫn tách biệt rõ module (`steps`, `judges`, `needs`, `illustrations`, `infrastructure`).
- **Tính tiến hóa cao**: Có thể thay thế LLM (Demo, Ollama trên máy, Gemini hoặc OpenAI) hoặc thay nơi lưu (trình duyệt, máy chủ) mà **không sửa một dòng code nào ở tầng Domain/Application**.

### 1.3. Thành phần cụ thể và phụ thuộc

| Thành phần | Trách nhiệm | Phụ thuộc vào | Không được làm |
| :--- | :--- | :--- | :--- |
| `domain/entities.js`, `contracts.js` | Phiên, bản đặc tả, quy tắc, Use Case, rủi ro, test case và các giao diện | Không gì cả | Gọi mạng, đọc trình duyệt |
| `domain/verification.js` | Tính điểm rủi ro, ma trận truy vết, tìm phụ thuộc vòng, tìm quy tắc không có người duyệt | `entities.js` | Hỏi AI |
| `application/SpecLoopOrchestrator` | Điều phối 8 bước, chạy Judge, lưu phiên | Giao diện ở Domain | Biết đang dùng AI hay nơi lưu nào |
| `application/steps`, `judges` | Mỗi bước một lớp, mỗi Judge một lớp | Domain | Tự chọn nơi lưu hoặc nhà cung cấp AI |
| `infrastructure/LLMProviders` | Đổi câu trả lời của từng AI về một khuôn, kiểm khuôn, hỏi lại một lần, thay bằng Demo khi hỏng | Domain, tri thức Demo | Ghi vào bản đặc tả |
| `infrastructure/DemoBlueprints`, `DemoSpec` | Khuôn nghiệp vụ dựng sẵn cho 18 loại chức năng và cách ghép thành đặc tả | Domain | Gọi mạng |
| `presentation/` | Hiển thị và nhận thao tác | Application | Chứa quy tắc nghiệp vụ |
| `api/*.php` | Giữ key, giới hạn lượt, lưu SQLite | File `.env` ngoài thư mục web | Trả key hoặc lỗi gốc của Google về trình duyệt |

```mermaid
flowchart TD
    UI["presentation: AppController, views"] --> ORC["application: SpecLoopOrchestrator"]
    UI --> CR["Điểm lắp ghép: AppController tạo các đối tượng thật"]
    CR --> INF["infrastructure: LLMProviders, Repositories, MarkdownExporter"]
    ORC --> STEP["application: 8 StepHandler"]
    ORC --> JUDGE["application: 5 AI Judge"]
    STEP --> DOM["domain: entities, contracts, verification"]
    JUDGE --> DOM
    INF --> DOM
    INF -. "HTTPS + mã truy cập" .-> PHP["api: GeminiGateway, ProjectArchive"]
    PHP --> DB[("SQLite, .env")]
    PHP --> GG["Google Gemini"]
```

### 1.4. Đường đi của bước 6, bước có nhiều việc nhất
1. Người dùng chọn mức chi tiết. `Step6BuildSpecification` gửi bản đặc tả hiện có cho AI (`step_6_apply`) để lấy Use Case, API, màn hình, yêu cầu phi chức năng.
2. Mã Use Case do ứng dụng đánh lại; quy tắc nào AI dẫn tới mà không có thật thì bỏ.
3. Hai câu hỏi `plan_risks` và `plan_tests` được gửi cùng lúc, vì cả hai chỉ cần kết quả của bước 1.
4. Ứng dụng tự tính điểm rủi ro, xếp rủi ro nặng lên trước, bỏ dẫn chiếu sai. Yêu cầu nào chưa có test case thì được thêm một khung, có ghi rõ là khung tự thêm.
5. Phiên và ảnh chụp phiên bản được lưu, giao diện vẽ lại.
6. AI trả sai khuôn thì hỏi lại một lần. Vẫn hỏng thì riêng phần đó dùng Demo và người dùng được báo lý do.

### 1.5. Yêu cầu chất lượng và cách kiến trúc đáp ứng

| Yêu cầu đo được | Cách đáp ứng | Cái giá phải trả |
| :--- | :--- | :--- |
| AI hỏng thì vẫn đi hết 8 bước | Demo thay thế trong `RemoteLLMProvider` | Bản đặc tả có thể gồm phần AI viết và phần Demo viết |
| Đổi nhà cung cấp AI không sửa Domain và Application | Giao diện `ILLMProvider` một phương thức | Mọi AI phải theo cùng một khuôn JSON |
| Key không rời máy chủ | `GeminiGateway` đứng giữa, chỉ nhận nhiệm vụ trong danh sách | Thêm nhiệm vụ mới phải sửa cả JavaScript và PHP |
| Mở lại được dự án lưu từ bản cũ | Trường mới trong `SpecDocument` luôn có giá trị rỗng mặc định | Dự án cũ thiếu phần mới cho tới khi làm lại |
| Mỗi yêu cầu có ít nhất một test case | `coverGaps` chạy bằng mã sau khi AI trả lời | Khung tự thêm cần người điền dữ liệu |

### 1.6. Phương án đã cân nhắc nhưng không chọn

| Phương án | Lý do không chọn |
| :--- | :--- |
| Microservices | Một nhóm nhỏ, một máy chủ chia sẻ, chưa có phần nào cần mở rộng riêng |
| React hoặc framework khác | Cần bước đóng gói; giao diện chỉ có 5 trang, ES6 Modules thuần đủ dùng và deploy thẳng từ Git |
| Để AI tự tính điểm rủi ro và độ phủ test | Kết quả thay đổi mỗi lần hỏi và không kiểm thử được |
| Gọi Gemini thẳng từ trình duyệt bằng key chung | Ai mở công cụ nhà phát triển cũng lấy được key |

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
        +ArchitectureDesign architecture
        +List~UseCaseSpec~ useCases
        +List~Risk~ risks
        +List~TestCase~ testCases
    }

    class ArchitectureDesign {
        +components
        +entities
        +dataFlow
        +deployment
        +alternatives
    }

    class Risk {
        +int probability
        +int impact
        +List~String~ refs
        +score() int
        +level() RiskLevel
    }

    class TestCase {
        +String type
        +List~String~ refs
        +List~String~ steps
        +String expected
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
    SpecDocument *-- ArchitectureDesign
    SpecDocument *-- Risk
    SpecDocument *-- TestCase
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

Có hai nơi lưu, mỗi nơi phục vụ một người dùng khác nhau:

| Nơi lưu | Ai dùng | Nội dung | Lớp phụ trách |
| :--- | :--- | :--- | :--- |
| `localStorage` của trình duyệt | Người làm đặc tả | Phiên, quyết định, vấn đề của Judge, ảnh chụp phiên bản | `LocalStorageSpecRepository` |
| SQLite trên máy chủ | Chủ trang | Bản sao của mọi dự án để xem lịch sử | `ProjectStore`, gọi qua `ProjectArchive` |

SQLite có một bảng, kết hợp **SQL** và **JSON Document**:

| Cột | Kiểu | Dùng để |
| :--- | :--- | :--- |
| `id` | TEXT, khóa chính | Lưu lại cùng dự án thì ghi đè, không tạo dòng mới |
| `title`, `raw_idea`, `current_step`, `status` | TEXT, INTEGER | Liệt kê mà không phải đọc toàn bộ nội dung |
| `created_at`, `updated_at` | TEXT, có chỉ mục trên `updated_at` | Sắp xếp, đếm số dự án mới trong ngày |
| `session_json` | TEXT | Toàn bộ phiên, gồm bản đặc tả |

**Vì sao không tách thành nhiều bảng:** bản đặc tả luôn được đọc và ghi nguyên khối, và cấu trúc của nó còn thay đổi (lần này thêm kiến trúc, rủi ro, test case mà không phải sửa bảng). Cái giá phải trả là không truy vấn được bằng SQL vào bên trong một quy tắc hay một test case.

---

## 4. Chứng minh áp dụng Nguyên lý SOLID

| Nguyên lý | Áp dụng cụ thể trong hệ thống | Lợi ích thực tế |
| :--- | :--- | :--- |
| **S — Single Responsibility** | Tách riêng `SpecLoopOrchestrator` (điều phối luồng), từng `StepHandler` (xử lý 1 bước trong 8 bước), từng `AIJudge` (đánh giá 1 khía cạnh), và `MarkdownExporter` (xuất file). | Sửa prompt của *Security Judge* không ảnh hưởng đến *Requirement Judge* hay logic lưu DB. |
| **O — Open/Closed** | Định nghĩa interface `IAIJudge` và `IStepHandler`. `SpecLoopOrchestrator` duyệt qua danh sách `List<IAIJudge>`. | Muốn thêm *Performance Judge* (Judge thứ 6) chỉ cần tạo class mới implement `IAIJudge` và đăng ký vào danh sách, **không sửa code Orchestrator**. |
| **L — Liskov Substitution** | Mọi implementation của `ILLMProvider` (`GeminiLLMProvider`, `ServerGeminiProvider`, `OpenAICompatibleProvider`, `DemoRuleBasedProvider`) và `IAIJudge` đều tuân thủ đúng contract đầu vào/ra (structured JSON). | Có thể thay Gemini bằng Ollama trên máy hoặc Demo (khi chạy unit test) mà hệ thống vẫn chạy đúng. |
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
   - Kiểm tra từng `AIJudge` với `DemoRuleBasedProvider` để xác minh phát hiện đúng các lỗi thiếu/mâu thuẫn/bảo mật.
   - Kiểm tra `MarkdownExporter` xuất đúng định dạng.
2. **Integration Test**:
   - Kiểm thử trọn vẹn vòng lặp 8 bước → chạy 5 AI Judge → phát hiện lỗi → sửa lỗi → chạy lại Judge → xuất bản đặc tả.
3. **Server Test** (`npm run test:server`): kiểm tra `GeminiGateway` với hàm gửi giả: mã truy cập, giới hạn lượt, từ chối yêu cầu lạ, không lộ key.
4. **Contract / Smoke Test**:
   - Chạy trọn quy trình với Gemini thật (kết quả ở mục 11) và kiểm việc thay bằng Demo khi AI trả JSON lỗi. Chưa thử với Ollama và OpenAI thật.

---

## 7. Đối chiếu & Kế thừa từ các hệ thống mã nguồn mở tham khảo (`references/`)

Để đảm bảo thiết kế của **SPECSOFT LOOP** bám sát thực tiễn công nghiệp (Spec-Driven Development) và tránh các lỗi phổ biến khi tích hợp LLM, kiến trúc trên đã tổng hợp và kế thừa có chọn lọc từ 5 repository mã nguồn mở:

| Repository tham khảo | Cơ chế / Ý tưởng nổi bật | Kế thừa vào thiết kế SPECSOFT LOOP |
| :--- | :--- | :--- |
| **`github/spec-kit`** (~156.4k ⭐) | Tách biệt `templates/`, `workflows/`, và phân lớp kiểm thử `unit / contract / integration`. | Chuẩn hóa đầu ra của `MarkdownExporter` theo template cố định; tổ chức bộ test theo lớp (`unit`, `integration`, `evals`, `server`). |
| **`gokulrajaram/ProductSpec`** (325 ⭐) | Gắn mã định danh cho từng hạng mục (`AC-`, `SM-`) và lưu **Decision Trace**; tách phần máy đọc (structured) khỏi phần người đọc. | Gắn ID (`UC-01`, `BR-01`, `AC-01`) trong `SpecDocument` (JSON) và lưu danh sách `decisions` trong phiên để truy vết chính xác nguồn gốc từng quy tắc. |
| **`nurettincoban/ai-prd-workflow`** (321 ⭐) | Quy trình từng bước nối tiếp nhau và kỹ thuật **planted problems (`evals/`)** cài sẵn lỗi để kiểm chứng AI kiểm tra chéo. | Thiết kế quy trình 8 bước (`IStepHandler`) và xây dựng kịch bản kiểm thử **planted problems** để chứng minh 5 AI Judge phát hiện được lỗi thiếu/mâu thuẫn/bảo mật. |
| **`OpenSQZ/GTPlanner`** (317 ⭐) | Triết lý **Determinism & Composability** (Context Engineering) kết hợp Web UI cho người dùng nhập ý tưởng tự nhiên. | Tách lõi xử lý (`Application/Domain`) độc lập với Web UI, ép kiểu đầu ra LLM về Structured JSON để loại bỏ sự mơ hồ. |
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

---

## 9. Quy tắc nghiệp vụ của chính SPECSOFT LOOP

| Mã | Quy tắc | Khi vi phạm | Nơi thi hành |
| :--- | :--- | :--- | :--- |
| QT-01 | Ý tưởng không được để trống | Không mở phiên, báo lỗi | `SpecLoopOrchestrator.startSession` |
| QT-02 | Phân tích lại khi chưa trả lời câu nào thì dùng lại phiên cũ; đã qua bước 1 thì mở phiên mới | Không tạo dự án trùng | `startSession` |
| QT-03 | Điều khách xác nhận luôn thắng điều hệ thống dự đoán | Dự đoán bị ghi đè | `NeedProfile` |
| QT-04 | Câu trả lời của AI phải đúng khuôn mới được đưa vào đặc tả | Hỏi lại một lần, rồi dùng Demo và báo lý do | `hasExpectedShape` |
| QT-05 | Mã BR, UC, RR, TC do ứng dụng đánh, không lấy từ AI | Dẫn chiếu không có thật bị bỏ | `StepHandlers`, `verification.js` |
| QT-06 | Điểm rủi ro = khả năng × ảnh hưởng, mỗi yếu tố từ 1 đến 3; từ 6 là Cao, từ 3 là Trung bình | Giá trị lạ được đưa về 2 | `Risk` |
| QT-07 | Mỗi quy tắc và mỗi Use Case có ít nhất một test case | Tự thêm khung test có đánh dấu | `coverGaps` |
| QT-08 | Vai trò duyệt trong quy tắc phải có trong danh sách tác nhân | Judge báo REQ-06, mức Cao | `rulesWithoutApprover` |
| QT-09 | Các thành phần không phụ thuộc vòng tròn | Judge báo ARCH-04, mức Cao | `dependencyProblems` |
| QT-10 | Gemini dùng chung cần mã truy cập và có giới hạn lượt mỗi ngày | Trả lỗi 401 hoặc 429, chuyển sang Demo | `GeminiGateway` |
| QT-11 | Chỉ mã chủ trang đọc được lịch sử dùng ứng dụng | Trả lỗi 401 | `ProjectArchive` |

---

## 10. Đánh giá rủi ro của đồ án

Cách chấm như QT-06.

| Mã | Rủi ro | Khả năng | Ảnh hưởng | Điểm | Mức | Đã làm để giảm | Khi đã xảy ra |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| R-01 | AI viết yêu cầu nghe hợp lý nhưng sai nghiệp vụ | 3 | 3 | 9 | Cao | Khách chốt từng bước, 5 Judge phản biện, các phép kiểm bằng mã không qua AI | Sửa ở bước 7, chạy lại Judge, xem lại phiên bản trước |
| R-02 | AI trả dữ liệu hỏng hoặc trả lời quá lâu | 3 | 2 | 6 | Cao | Kiểm khuôn, hỏi lại một lần, có Demo thay thế | Người dùng thấy lý do và vẫn đi tiếp được |
| R-03 | Người dùng nhập thông tin mật vào ý tưởng | 2 | 3 | 6 | Cao | Có dòng nhắc cạnh ô nhập; chỉ chủ trang đọc được lịch sử | Xóa dòng đó trong SQLite; hiện chưa có nút xóa trên giao diện |
| R-04 | Lộ API key | 1 | 3 | 3 | Trung bình | Key ở ngoài thư mục web, không vào Git, lỗi trả về không kèm key | Thu hồi key ở Google AI Studio và thay trong `.env` |
| R-05 | Hết lượt gọi Gemini ngay lúc demo | 2 | 2 | 4 | Trung bình | Giới hạn lượt mỗi ngày, khách không có mã dùng Demo | Chuyển nguồn AI sang Demo hoặc key riêng |
| R-06 | Trình duyệt giữ mã cũ sau khi cập nhật | 2 | 2 | 4 | Trung bình | Đổi số phiên bản trong địa chỉ file, `.htaccess` bắt hỏi lại máy chủ | Tải lại trang bỏ qua bộ nhớ đệm |
| R-07 | Bộ nhớ trình duyệt đầy vì nhiều dự án | 1 | 2 | 2 | Thấp | Mỗi dự án được gửi thêm một bản lên máy chủ | Chủ trang mở lại bản trên máy chủ |
| R-08 | Khuôn Demo không hợp lĩnh vực lạ | 3 | 1 | 3 | Trung bình | Có khuôn chung cho chức năng lạ, giao diện ghi rõ đang dùng Demo | Đổi sang AI thật |

---

## 11. Test case và kết quả

Chạy lại: `npm test` và `npm run test:server`. Kết quả ngày 2026-12-23: 85/85 bài JavaScript đạt, hai bộ kiểm phía máy chủ đạt tất cả.

| Mã | Tình huống | Dữ liệu | Kết quả mong đợi | Kiểm | Nơi chạy | Kết quả |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| T-01 | Đi hết 8 bước | Quản lý học sinh cấp 3, bước 4 chọn B | Xuất bản được, không còn vấn đề mở | Cả quy trình | `full_loop` | Đạt |
| T-02 | Mọi tổ hợp lựa chọn bước 2 đến 5 | 5 lĩnh vực × 81 tổ hợp = 405 lần | Không thiếu Use Case, không dẫn chiếu sai, mọi yêu cầu có test | QT-05, QT-07 | `spec_depth` | Đạt |
| T-03 | Người duyệt không tồn tại | Chỉ có Giáo viên và Học sinh, nhưng cần ban giám hiệu duyệt | Judge báo REQ-06 mức Cao | QT-08 | `verification`, `spec_depth` | Đạt |
| T-04 | Phụ thuộc vòng tròn | Web cần Kho, Kho cần Web | Judge báo ARCH-04 mức Cao | QT-09 | `spec_depth` | Đạt |
| T-05 | Ngưỡng mức rủi ro | 1×2, 1×3, 2×2, 2×3, 3×3 | Thấp, Trung bình, Trung bình, Cao, Cao | QT-06 | `verification` | Đạt |
| T-06 | AI đưa điểm rủi ro vô lý | Khả năng 9, ảnh hưởng "rất cao" | Đưa về 2 × 2 = 4 | QT-06 | `verification` | Đạt |
| T-07 | AI bỏ sót test | Có 1 quy tắc, 1 Use Case, AI chỉ viết test cho quy tắc | Thêm đúng một khung cho Use Case, chạy lại không thêm nữa | QT-07 | `verification` | Đạt |
| T-08 | AI trả JSON hỏng một lần, rồi hai lần | Ký tự lạ trong JSON | Lần đầu hỏi lại và dùng kết quả tốt; hỏng hai lần thì dùng Demo | QT-04 | `ai_settings` | Đạt |
| T-09 | AI bịa trích dẫn | Câu không có trong lời khách | Bị loại | QT-04 | `need_prediction` | Đạt |
| T-10 | Phân tích lại ý tưởng | Trước và sau khi qua bước 1 | Dùng lại phiên, rồi mở phiên mới | QT-02 | `idea_analysis_and_versions` | Đạt |
| T-11 | Khách xác nhận ngược với dự đoán | Bằng chứng cũ rất mạnh | Lời xác nhận thắng | QT-03 | `need_prediction` | Đạt |
| T-12 | Sai mã truy cập, hết lượt trong ngày | Mã sai; lượt thứ ba khi giới hạn là 2 | Lỗi 401, lỗi 429, không gọi Google | QT-10 | `gemini_gateway` | Đạt |
| T-13 | Google báo lỗi có chứa key | Lỗi 400, 403, 429, 500 | Trình duyệt chỉ nhận mã lỗi chung | R-04 | `gemini_gateway` | Đạt |
| T-14 | Đọc lịch sử bằng mã truy cập thường | `ACCESS_CODE` thay cho `OWNER_CODE` | Lỗi 401 | QT-11 | `project_archive` | Đạt |
| T-15 | Chèn thẻ HTML vào phạm vi | `<script>x</script>` | Hiện thành chữ, không chạy | Bảo mật | `illustrations` | Đạt |
| T-16 | Mở dự án lưu từ bản cũ | Không có rủi ro, test case | Mở và xuất được, ghi "Chưa xác định" | Tương thích | `verification` | Đạt |
| T-17 | Ứng dụng chỉ có một vai trò | Người bán hàng, dữ liệu đã mã hóa | Security Judge không đòi phân quyền, nhưng vẫn báo khi được xóa mọi lúc không cần duyệt | Security Judge | `spec_depth` | Đạt |
| T-18 | Lỗi cài sẵn cho 5 Judge | 15 lỗi, mỗi lỗi một đặc tả | Judge bắt đúng lỗi; 10 lỗi mới còn được thử với đặc tả đúng để chắc là không báo nhầm | Cả 5 Judge | `planted_problems`, `spec_depth` | Đạt |

### 11.1. Chạy thử với Gemini thật
Ngày 2026-12-23, một lần chạy trọn 8 bước cho ý tưởng "phần mềm quản lý bán hàng cho tiệm tạp hóa nhỏ, mẹ lớn tuổi, có ghi nợ khách quen", mô hình `gemini-3.8-flash`, gọi qua `GeminiGateway` bằng dòng lệnh trên máy chủ, không qua giao diện web:

| Chỉ số | Kết quả |
| :--- | :--- |
| Lượt gọi AI | 28, không lượt nào phải hỏi lại hay chuyển sang Demo |
| Câu trả lời lâu nhất | 32 giây (bước 6), giới hạn của trình duyệt là 60 giây |
| Đặc tả thu được | 7 quy tắc, 7 Use Case, 4 thành phần, 7 rủi ro, 13 test case |
| Độ phủ | Cả 14 yêu cầu có test case, không phải thêm khung tự động |
| Judge | Nêu 10 vấn đề, trong đó có mâu thuẫn thật: được xóa đơn tiền mặt nhưng không có màn hình nào để làm việc đó |

Lần chạy này lộ ra ba lỗi, đã sửa và có bài kiểm: các bước bị đánh số hai lần; Security Judge đòi thử sai quyền dù ứng dụng chỉ có một vai trò; Security Judge không nhận ra mã hóa đã ghi ở phần lưu trữ. Chưa chạy lại Gemini sau khi sửa.

**Giới hạn:** đây là một lần chạy với một ý tưởng, nên chỉ chứng minh quy trình chạy được, không phải số đo chất lượng trung bình của AI.

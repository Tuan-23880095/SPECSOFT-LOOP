import { ILLMProvider } from '../domain/contracts.js';
import { analyzeIdeaOffline, withComparison } from './DemoKnowledge.js';
import { extractSignalsOffline, phraseQuestionOffline, withSupports } from './DemoNeeds.js';
import { NEED_DIMENSIONS } from '../domain/needs.js';

const NEED_VOCABULARY = NEED_DIMENSIONS.map((d) => `${d.key}: ${d.values.map((v) => `${v.key} (${v.label})`).join(' | ')}`).join('; ');

/** Chỉ dẫn dùng chung cho mọi LLM thật, để các provider trả về cùng một khuôn JSON. */
function buildInstruction(taskType, payload) {
  return `Bạn là hệ thống SPECSOFT LOOP. Nhiệm vụ: ${taskType}.
Dữ liệu ngữ cảnh JSON: ${JSON.stringify(payload)}
Yêu cầu: Trả về DUY NHẤT một JSON object hợp lệ bằng tiếng Việt (không bọc markdown).
- Nếu là analyze_idea: trả về {"summary": "2-3 câu nêu cách bạn hiểu ý tưởng", "problems": ["3 vấn đề chính cần giải quyết"], "confidence": "LOW|MEDIUM|HIGH", "topics": ["tối đa 4 chủ đề ngắn"]}.
- Nếu là *_prompt: trả về {"question": "...", "explanation": "...", "options": [{"key":"A","label":"...","fit":"phù hợp khi nào","pros":"điểm mạnh","cons":"điểm cần lưu ý"},{"key":"B",...},{"key":"C",...},{"key":"D","label":"Phương án khác"}], "recommendation": {"key":"A|B|C","reason":"vì sao nên chọn"}}.
  Mỗi phương án A, B, C nên có thêm "supports": {"<khía cạnh>": "<giá trị>"} cho biết nó phục vụ mong muốn nào của khách, chỉ dùng từ vựng này: ${NEED_VOCABULARY}. Không chắc thì bỏ qua "supports".
  document.customerNeeds là mong muốn của khách (confirmed=false nghĩa là mới dự đoán), document.clarifications là điều khách đã nói rõ. Hãy đặt câu hỏi và phương án bám theo các điều đó.
- Nếu là extract_signals: đọc "text" là lời khách, trả về {"signals": [{"dimension":"...","value":"...","strength":"strong|medium|weak","quote":"..."}]}. Chỉ dùng dimension và value có trong "dimensions". "quote" phải chép nguyên văn một cụm trong "text". Khách không nhắc tới thì không đưa vào. Không suy diễn về tâm lý hay đời tư của khách.
- Nếu là phrase_question: viết lại "template" cho hợp lĩnh vực và cách nói của khách, trả về {"question":"...","options":["..."]}. Giữ đúng số lượng, thứ tự và ý nghĩa của options; thay hết các chỗ trong ngoặc nhọn; câu ngắn, không dùng thuật ngữ kỹ thuật.
- Nếu là judge_evaluate: trả về {"issues": [{"id":"...", "severity":"HIGH|MEDIUM|LOW", "targetRef":"...", "description":"...", "suggestion":"..."}]} (mảng rỗng nếu không có lỗi thêm).`;
}

/**
 * Adapter + Strategy Pattern cho các LLM Provider:
 * - DemoRuleBasedProvider: chạy offline/demo mượt mà không cần API key.
 * - GeminiLLMProvider: gọi trực tiếp Google Gemini REST API.
 * - OpenAICompatibleProvider: gọi OpenAI, Groq, OpenRouter hoặc Ollama local.
 */
export class DemoRuleBasedProvider extends ILLMProvider {
  get providerName() {
    return 'Demo Mode (Offline Rule-based)';
  }

  _isSchoolExample(idea = '') {
    return /học sinh|trường|điểm|cấp 3|thpt/i.test(idea);
  }

  async completeStructured(taskType, payload) {
    const idea = payload.rawIdea || payload.document?.rawIdea || '';
    const isSchool = this._isSchoolExample(idea);
    const result = this._answer(taskType, payload, idea, isSchool);
    return withSupports(taskType, withComparison(taskType, result, isSchool), isSchool);
  }

  _answer(taskType, payload, idea, isSchool) {
    switch (taskType) {
      case 'analyze_idea':
        return analyzeIdeaOffline(idea);

      case 'extract_signals':
        return extractSignalsOffline(payload.text);

      case 'phrase_question':
        return phraseQuestionOffline(payload);

      case 'step_1_prompt':
        return {
          question: isSchool
            ? 'Phạm vi hệ thống quản lý học sinh cấp 3 của bạn áp dụng cho quy mô nào?'
            : 'Phạm vi triển khai của hệ thống là gì?',
          explanation: 'Xác định đúng phạm vi ngay từ đầu giúp chọn kiến trúc và mô hình dữ liệu phù hợp.',
          options: isSchool
            ? [
                { key: 'A', label: 'Quản lý một trường THPT duy nhất', example: '1 cơ sở, 1.500–2.500 học sinh' },
                { key: 'B', label: 'Quản lý nhiều trường (Sở/Hệ thống liên trường)', example: 'Đa tenant, tách dữ liệu từng trường' },
                { key: 'C', label: 'Chỉ quản lý lớp học / trung tâm nhỏ', example: 'Quy mô < 300 học sinh' },
                { key: 'D', label: 'Phương án khác', example: 'Tự nhập mô tả phạm vi' },
              ]
            : [
                { key: 'A', label: 'Ứng dụng cho 1 tổ chức / doanh nghiệp đơn lẻ (Single-tenant)' },
                { key: 'B', label: 'Nền tảng SaaS cho nhiều tổ chức dùng chung (Multi-tenant)' },
                { key: 'C', label: 'Ứng dụng nội bộ quy mô nhỏ (MVP)' },
                { key: 'D', label: 'Phương án khác' },
              ],
        };

      case 'step_1_apply':
        return {
          projectTitle: isSchool ? 'Hệ thống Quản lý Học sinh THPT' : `Đặc tả: ${idea.slice(0, 50)}`,
          scope: payload.chosen,
        };

      case 'step_2_prompt':
        return {
          question: 'Những nhóm người dùng (Actors) nào sẽ sử dụng hệ thống?',
          explanation: 'Mỗi nhóm người dùng cần quyền hạn và giao diện tách biệt để đảm bảo bảo mật.',
          options: isSchool
            ? [
                { key: 'A', label: 'Ban giám hiệu, Giáo viên, Học sinh, Phụ huynh' },
                { key: 'B', label: 'Ban giám hiệu, Giáo vụ, Giáo viên (chưa mở cho Phụ huynh)' },
                { key: 'C', label: 'Chỉ Giáo viên và Học sinh' },
                { key: 'D', label: 'Phương án khác' },
              ]
            : [
                { key: 'A', label: 'Quản trị viên (Admin), Nhân viên nghiệp vụ, Khách hàng cuối' },
                { key: 'B', label: 'Quản trị viên và Người dùng nội bộ' },
                { key: 'C', label: 'Chỉ 1 vai trò người dùng chính + Admin' },
                { key: 'D', label: 'Phương án khác' },
              ],
        };

      case 'step_2_apply':
        return {
          actors: payload.chosen.split(',').map((s) => s.trim()).filter(Boolean),
        };

      case 'step_3_prompt':
        return {
          question: 'Hệ thống cần ưu tiên những nhóm chức năng cốt lõi nào trong phiên bản đầu?',
          explanation: 'Tập trung vào nhóm chức năng lõi giúp bản đặc tả khả thi và kiểm thử được.',
          options: isSchool
            ? [
                { key: 'A', label: 'Quản lý điểm, Điểm danh, Thời khóa biểu, Hồ sơ học sinh' },
                { key: 'B', label: 'Quản lý hồ sơ học sinh, Quản lý điểm, Báo cáo học tập' },
                { key: 'C', label: 'Điểm danh thông minh, Thông báo phụ huynh, Thời khóa biểu' },
                { key: 'D', label: 'Phương án khác' },
              ]
            : [
                { key: 'A', label: 'Quản lý danh mục chính, Quy trình xử lý nghiệp vụ, Báo cáo thống kê, Phân quyền' },
                { key: 'B', label: 'Đăng nhập/Phân quyền, Nhập liệu & Tra cứu, Xuất báo cáo' },
                { key: 'C', label: 'Cổng người dùng tự phục vụ, Bảng điều khiển quản trị, Thông báo' },
                { key: 'D', label: 'Phương án khác' },
              ],
        };

      case 'step_3_apply':
        return {
          features: payload.chosen.split(',').map((s) => s.trim()).filter(Boolean),
        };

      case 'step_4_prompt':
        return {
          question: isSchool
            ? 'Giáo viên có được sửa điểm sau khi đã công bố kết quả học tập không?'
            : 'Khi dữ liệu nghiệp vụ đã xác nhận/công bố, người dùng có được phép sửa trực tiếp không?',
          explanation: 'Quy tắc nghiệp vụ này quyết định luồng phê duyệt, phân quyền và nhật ký kiểm toán.',
          options: isSchool
            ? [
                { key: 'A', label: 'Được sửa bất cứ lúc nào.' },
                { key: 'B', label: 'Chỉ được sửa khi ban giám hiệu phê duyệt.' },
                { key: 'C', label: 'Không được sửa sau khi công bố.' },
                { key: 'D', label: 'Phương án khác.' },
              ]
            : [
                { key: 'A', label: 'Được sửa tự do bất cứ lúc nào.' },
                { key: 'B', label: 'Chỉ được sửa khi có yêu cầu và cấp quản lý phê duyệt.' },
                { key: 'C', label: 'Không được sửa, chỉ được tạo bản ghi điều chỉnh mới.' },
                { key: 'D', label: 'Phương án khác.' },
              ],
        };

      case 'step_4_apply': {
        let statement = payload.chosen;
        if (isSchool && /phê duyệt/i.test(payload.chosen)) {
          statement = 'Giáo viên phải gửi yêu cầu và được ban giám hiệu phê duyệt trước khi sửa điểm.';
        } else if (isSchool && /không được sửa/i.test(payload.chosen)) {
          statement = 'Hệ thống khóa quyền chỉnh sửa điểm ngay sau khi kết quả học tập được công bố.';
        }
        return {
          ruleId: 'BR-01',
          ruleTitle: isSchool ? 'Quy tắc chỉnh sửa điểm sau công bố' : 'Quy tắc kiểm soát chỉnh sửa dữ liệu',
          statement,
        };
      }

      case 'step_5_prompt':
        return {
          question: 'Đề xuất kiến trúc phần mềm & mô hình lưu trữ dữ liệu phù hợp nhất?',
          explanation: 'Kiến trúc phải xuất phát từ quy mô người dùng và khả năng mở rộng, tránh phức tạp hóa không cần thiết.',
          options: [
            { key: 'A', label: 'Modular Monolith + SQL (PostgreSQL/SQLite)' },
            { key: 'B', label: 'Layered Architecture + SQL kết hợp JSON Document' },
            { key: 'C', label: 'Clean Architecture + SQL (tách rõ Domain/UseCase)' },
            { key: 'D', label: 'Phương án khác' },
          ],
        };

      case 'step_5_apply':
        return {
          architectureChoice: payload.chosen.split('+')[0].trim(),
          architectureRationale: 'Phù hợp quy mô dự án, dễ kiểm thử, dễ bảo trì và có thể tách module khi mở rộng.',
          dataStorageChoice: payload.chosen.includes('+') ? payload.chosen.split('+')[1].trim() : 'SQL (CSDL quan hệ)',
        };

      case 'step_6_prompt':
        return {
          question: 'Bạn muốn sinh bản đặc tả chi tiết theo mức độ nào?',
          explanation: 'Hệ thống sẽ tổng hợp Use Case, mô hình dữ liệu, API, giao diện và quy tắc nghiệp vụ.',
          options: [
            { key: 'A', label: 'Đầy đủ chuẩn (Use Case + API + Dữ liệu + Giao diện + NFR)' },
            { key: 'B', label: 'Trọng tâm Use Case và Quy tắc nghiệp vụ' },
            { key: 'C', label: 'Trọng tâm API và Mô hình dữ liệu' },
            { key: 'D', label: 'Phương án khác' },
          ],
        };

      case 'step_6_apply': {
        const doc = payload.document;
        const actors = doc.actors.length ? doc.actors : ['Người dùng'];
        const features = doc.features.length ? doc.features : ['Chức năng cốt lõi'];
        return {
          useCases: features.slice(0, 4).map((f, idx) => ({
            id: `UC-0${idx + 1}`,
            name: f,
            actor: actors[idx % actors.length],
            trigger: `Người dùng chọn chức năng "${f}" trên giao diện`,
            mainFlow: `1. Xác thực quyền (${actors[idx % actors.length]}). 2. Nhập/tra cứu dữ liệu ${f}. 3. Kiểm tra quy tắc nghiệp vụ và lưu CSDL.`,
            acceptanceCriteria: [
              `Given người dùng đúng vai trò, When thực hiện ${f}, Then hệ thống lưu thành công và trả HTTP 200/201.`,
              `Given người dùng sai quyền, When truy cập ${f}, Then hệ thống từ chối HTTP 403.`,
            ],
          })),
          apiEndpoints: [
            'POST /api/auth/login — Đăng nhập & cấp token phân quyền',
            ...features.slice(0, 3).map((f, i) => `GET/POST /api/v1/module-${i + 1} — Xử lý ${f}`),
          ],
          uiScreens: ['Màn hình Đăng nhập & Phân quyền', ...features.slice(0, 3).map((f) => `Màn hình ${f}`)],
          nonFunctionalRequirements: [
            'Bảo mật: Xác thực phiên và phân quyền theo vai trò (RBAC).',
            'Hiệu năng: Thời gian phản hồi API < 500ms với tác vụ chuẩn.',
            'Khả năng kiểm toán: Ghi log mọi thao tác thay đổi dữ liệu quan trọng (Audit Log).',
            ...(doc.clarifications || []).map((c) => `${c.label}: ${c.text}.`),
            ...(doc.customerNeeds || [])
              .filter((n) => n.dimension === 'device')
              .map((n) => `Thiết bị: giao diện ưu tiên dùng ${n.text.toLowerCase()}${n.confirmed ? '.' : ' (giả định, cần khách xác nhận).'}`),
          ],
        };
      }

      case 'step_7_prompt':
        return {
          question: 'Chạy 5 AI Judge phản biện bản đặc tả hiện tại trước khi xuất bản?',
          explanation: 'Requirement, Architecture, Security, Testing và Feasibility Judge sẽ rà soát độc lập.',
          options: [
            { key: 'A', label: 'Chạy toàn bộ 5 AI Judge ngay bây giờ' },
            { key: 'B', label: 'Bổ sung thêm ràng buộc bảo mật & chạy 5 AI Judge' },
            { key: 'C', label: 'Chuyển thẳng sang bước hoàn thiện' },
            { key: 'D', label: 'Phương án khác' },
          ],
        };

      case 'step_7_apply':
        return /bổ sung/i.test(payload.chosen)
          ? { addedNfr: 'Bắt buộc mã hóa mật khẩu và ghi nhật ký truy cập dữ liệu nhạy cảm.' }
          : {};

      case 'step_8_prompt':
        return {
          question: 'Xác nhận xuất bản Đặc tả phần mềm hoàn chỉnh?',
          explanation: 'Bạn có thể tải về file Markdown (.md) hoặc in PDF để bàn giao cho đội phát triển.',
          options: [
            { key: 'A', label: 'Xác nhận và xuất bản đặc tả cuối cùng' },
            { key: 'B', label: 'Xuất bản kèm toàn bộ lịch sử quyết định (Decision Trace)' },
            { key: 'C', label: 'Xuất bản dạng tóm tắt cho quản lý' },
            { key: 'D', label: 'Phương án khác' },
          ],
        };

      case 'judge_evaluate':
        return { issues: [] };

      default:
        return {};
    }
  }
}

export class GeminiLLMProvider extends ILLMProvider {
  constructor({ apiKey, model = 'gemini-2.0-flash' }) {
    super();
    this.apiKey = apiKey;
    this.model = model;
    this._fallback = new DemoRuleBasedProvider();
  }

  get providerName() {
    return `Google Gemini (${this.model})`;
  }

  async completeStructured(taskType, payload) {
    if (!this.apiKey) {
      return this._fallback.completeStructured(taskType, payload);
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const prompt = buildInstruction(taskType, payload);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      return JSON.parse(text);
    } catch {
      return this._fallback.completeStructured(taskType, payload);
    }
  }
}

export class OpenAICompatibleProvider extends ILLMProvider {
  constructor({ baseUrl = 'http://localhost:11434/v1', apiKey = 'ollama', model = 'qwen3.6:27b' }) {
    super();
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.model = model;
    this._fallback = new DemoRuleBasedProvider();
  }

  get providerName() {
    return `OpenAI-Compatible (${this.model})`;
  }

  async completeStructured(taskType, payload) {
    const prompt = buildInstruction(taskType, payload);
    try {
      const resp = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content || '{}';
      return JSON.parse(text);
    } catch {
      return this._fallback.completeStructured(taskType, payload);
    }
  }
}

export class LLMProviderFactory {
  static create(config = { type: 'demo' }) {
    switch (config.type) {
      case 'gemini':
        return new GeminiLLMProvider({ apiKey: config.apiKey, model: config.model || 'gemini-2.0-flash' });
      case 'openai':
      case 'ollama':
        return new OpenAICompatibleProvider({
          baseUrl: config.baseUrl || (config.type === 'ollama' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1'),
          apiKey: config.apiKey || 'ollama',
          model: config.model || (config.type === 'ollama' ? 'qwen3.6:27b' : 'gpt-4o-mini'),
        });
      case 'demo':
      default:
        return new DemoRuleBasedProvider();
    }
  }
}

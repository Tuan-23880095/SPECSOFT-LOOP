import { ILLMProvider } from '../domain/contracts.js';
import { actorFor, analyzeIdeaOffline, isSchoolIdea, withComparison } from './DemoKnowledge.js';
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
- Nếu là step_N_apply: "chosen" là phương án khách đã chọn, hãy ghi nó vào đặc tả:
  step_1_apply: {"projectTitle":"tên dự án ngắn","scope":"phạm vi"}.
  step_2_apply: {"actors":["tên vai trò"]}. step_3_apply: {"features":["tên chức năng ngắn"]}.
  step_4_apply: {"ruleId":"BR-01","ruleTitle":"...","statement":"quy tắc nghiệp vụ"}.
  step_5_apply: {"architectureChoice":"...","architectureRationale":"...","dataStorageChoice":"..."}.
  step_6_apply: {"useCases":[{"id":"UC-01","name":"...","actor":"một hoặc nhiều vai trò trong document.actors, cách nhau bằng dấu phẩy","trigger":"...","mainFlow":"1. ... 2. ...","acceptanceCriteria":["Given ..., When ..., Then ..."]}],"apiEndpoints":["GET /api/... — mô tả"],"uiScreens":["..."],"nonFunctionalRequirements":["..."]}. Mọi phần tử của apiEndpoints, uiScreens, nonFunctionalRequirements là chuỗi.
  step_7_apply: {"addedNfr":"..."} nếu lựa chọn yêu cầu bổ sung ràng buộc, ngược lại {}.
- Nếu là extract_signals: đọc "text" là lời khách, trả về {"signals": [{"dimension":"...","value":"...","strength":"strong|medium|weak","quote":"..."}]}. Chỉ dùng dimension và value có trong "dimensions". "quote" phải chép nguyên văn một cụm trong "text". Khách không nhắc tới thì không đưa vào. Không suy diễn về tâm lý hay đời tư của khách.
- Nếu là phrase_question: viết lại "template" cho hợp lĩnh vực và cách nói của khách, trả về {"question":"...","options":["..."]}. Giữ đúng số lượng, thứ tự và ý nghĩa của options; thay hết các chỗ trong ngoặc nhọn; câu ngắn, không dùng thuật ngữ kỹ thuật.
- Nếu là judge_evaluate: trả về {"issues": [{"id":"...", "severity":"HIGH|MEDIUM|LOW", "targetRef":"...", "description":"...", "suggestion":"..."}]} (mảng rỗng nếu không có lỗi thêm).`;
}

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTextList = (v) => Array.isArray(v) && v.every(isText);
const isFilledTextList = (v) => isTextList(v) && v.length > 0;
const optional = (check) => (v) => v === undefined || v === null || check(v);

/** Phần tối thiểu mà các bước cần. LLM trả thiếu hoặc sai kiểu thì không được đưa vào đặc tả. */
const RESULT_SHAPES = Object.freeze({
  step_1_apply: { projectTitle: optional(isText), scope: optional(isText) },
  step_2_apply: { actors: isFilledTextList },
  step_3_apply: { features: isFilledTextList },
  step_4_apply: { statement: isText, ruleId: optional(isText), ruleTitle: optional(isText) },
  step_5_apply: { architectureChoice: isText, architectureRationale: optional(isText), dataStorageChoice: optional(isText) },
  step_6_apply: {
    useCases: (v) =>
      Array.isArray(v) &&
      v.length > 0 &&
      v.every((u) => u && [u.id, u.name, u.actor, u.trigger, u.mainFlow].every(isText) && isTextList(u.acceptanceCriteria)),
    apiEndpoints: optional(isTextList),
    uiScreens: optional(isTextList),
    nonFunctionalRequirements: optional(isTextList),
  },
  step_7_apply: { addedNfr: optional(isText) },
  judge_evaluate: { issues: (v) => Array.isArray(v) && v.every((i) => i && isText(i.description)) },
});
const PROMPT_SHAPE = Object.freeze({
  question: isText,
  options: (v) =>
    Array.isArray(v) && v.every((o) => o && isText(o.label)) && v.map((o) => o.key).join() === 'A,B,C,D',
});

export function hasExpectedShape(taskType, result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return false;
  const shape = /^step_\d_prompt$/.test(taskType) ? PROMPT_SHAPE : RESULT_SHAPES[taskType] || {};
  return Object.entries(shape).every(([field, check]) => check(result[field]));
}

/**
 * Adapter + Strategy Pattern cho các LLM Provider:
 * - DemoRuleBasedProvider: chạy offline/demo mượt mà không cần API key.
 * - GeminiLLMProvider: gọi trực tiếp Google Gemini REST API.
 * - ServerGeminiProvider: gọi Gemini qua máy chủ của web, dùng key chung và mã truy cập.
 * - OpenAICompatibleProvider: gọi OpenAI, Groq, OpenRouter hoặc Ollama local.
 */
export class DemoRuleBasedProvider extends ILLMProvider {
  get providerName() {
    return 'Demo Mode (Offline Rule-based)';
  }

  async completeStructured(taskType, payload) {
    const idea = payload.rawIdea || payload.document?.rawIdea || '';
    const isSchool = isSchoolIdea(idea);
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
            actor: actorFor(f, actors),
            trigger: `Người dùng chọn chức năng "${f}" trên giao diện`,
            mainFlow: `1. Xác thực quyền (${actorFor(f, actors)}). 2. Nhập/tra cứu dữ liệu ${f}. 3. Kiểm tra quy tắc nghiệp vụ và lưu CSDL.`,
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

export const GEMINI_MODEL = 'gemini-3.8-flash';
const REQUEST_TIMEOUT_MS = 60000;

/** Lỗi gọi AI kèm lời giải thích cho người dùng, không bao giờ chứa API key. */
class LLMRequestError extends Error {}

/** AI có trả lời nhưng nội dung hỏng. Thường chỉ là lỗi nhất thời nên đáng hỏi lại. */
class MalformedReplyError extends LLMRequestError {
  constructor() {
    super('AI trả lời không đúng khuôn');
  }
}

function explainStatus(status, model) {
  if (status === 400 || status === 401 || status === 403) return 'API key không đúng, hoặc không được phép dùng mô hình này';
  if (status === 404) return `không tìm thấy mô hình ${model}`;
  if (status === 429) return 'đã hết lượt gọi của API key, hãy chờ một lát';
  return `máy chủ AI báo lỗi ${status}`;
}

/**
 * Template Method cho các AI gọi qua mạng: lớp con chỉ cần biết cách gửi yêu cầu và lấy chữ trả về.
 * AI trả lời sai khuôn thì hỏi lại đúng một lần.
 * Khi AI không dùng được thì trả lời bằng Demo để vòng hỏi không đứt, và báo lý do qua onFallback.
 */
class RemoteLLMProvider extends ILLMProvider {
  constructor({ model, onFallback = () => {} }) {
    super();
    this.model = model;
    this._onFallback = onFallback;
    this._fallback = new DemoRuleBasedProvider();
  }

  async completeStructured(taskType, payload) {
    try {
      const prompt = buildInstruction(taskType, payload);
      try {
        return await this._ask(taskType, prompt);
      } catch (error) {
        if (!(error instanceof MalformedReplyError)) throw error;
        return await this._ask(taskType, prompt);
      }
    } catch (error) {
      this._onFallback(this._explain(error));
      return this._fallback.completeStructured(taskType, payload);
    }
  }

  async _ask(taskType, prompt) {
    const result = this._parse(await this._send(prompt));
    if (!hasExpectedShape(taskType, result)) throw new MalformedReplyError();
    return result;
  }

  /** @returns {Promise<string>} Phần chữ JSON do AI trả về. */
  async _send(prompt) {
    throw new Error('RemoteLLMProvider._send must be implemented');
  }

  async _post(url, headers, body) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!resp.ok) throw new LLMRequestError(await this._explainResponse(resp));
    return resp.json();
  }

  /** Lời giải thích khi máy chủ AI trả về mã lỗi. */
  async _explainResponse(resp) {
    return explainStatus(resp.status, this.model);
  }

  _parse(text) {
    try {
      return JSON.parse(text);
    } catch {
      throw new MalformedReplyError();
    }
  }

  _explain(error) {
    if (error instanceof LLMRequestError) return error.message;
    return error?.name === 'TimeoutError' ? 'AI trả lời quá lâu' : 'không kết nối được tới máy chủ AI';
  }
}

export class GeminiLLMProvider extends RemoteLLMProvider {
  constructor({ apiKey, model = GEMINI_MODEL, onFallback }) {
    super({ model, onFallback });
    this.apiKey = apiKey;
  }

  get providerName() {
    return `Google Gemini (${this.model})`;
  }

  async _send(prompt) {
    if (!this.apiKey) throw new LLMRequestError('chưa nhập API key');
    const data = await this._post(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`,
      { 'x-goog-api-key': this.apiKey },
      { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }
    );
    const parts = data?.candidates?.[0]?.content?.parts || [];
    return parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  }
}

const SERVER_ERRORS = Object.freeze({
  not_configured: 'máy chủ chưa được cài API key',
  access_code: 'mã truy cập không đúng',
  too_large: 'bản đặc tả quá dài',
  daily_limit: 'đã hết lượt dùng chung của hôm nay',
  gemini_quota: 'API key dùng chung đã hết lượt gọi, hãy chờ một lát',
  gemini_rejected: 'Google không chấp nhận API key trên máy chủ',
  gemini_unavailable: 'máy chủ Gemini đang không trả lời',
});

/** Gọi Gemini qua api/gemini.php. Key nằm trên máy chủ, trình duyệt chỉ gửi mã truy cập. */
export class ServerGeminiProvider extends RemoteLLMProvider {
  constructor({ accessCode, endpoint = './api/gemini.php', onFallback }) {
    super({ model: GEMINI_MODEL, onFallback });
    this.accessCode = accessCode;
    this.endpoint = endpoint;
  }

  get providerName() {
    return `Google Gemini dùng chung (${this.model})`;
  }

  async _send(prompt) {
    if (!this.accessCode) throw new LLMRequestError('chưa nhập mã truy cập');
    // Header chỉ nhận ký tự ASCII; mã có dấu chắc chắn sai nên báo luôn.
    if (!/^[\x21-\x7e]+$/.test(this.accessCode)) throw new LLMRequestError(SERVER_ERRORS.access_code);
    const data = await this._post(this.endpoint, { 'X-Access-Code': this.accessCode }, { prompt });
    return data?.text || '';
  }

  async _explainResponse(resp) {
    const { error } = await resp.json().catch(() => ({}));
    return SERVER_ERRORS[error] || `máy chủ của web báo lỗi ${resp.status}`;
  }
}

export class OpenAICompatibleProvider extends RemoteLLMProvider {
  constructor({ baseUrl = 'http://localhost:11434/v1', apiKey = 'ollama', model = 'qwen3.6:27b', onFallback }) {
    super({ model, onFallback });
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
  }

  get providerName() {
    return `OpenAI-Compatible (${this.model})`;
  }

  async _send(prompt) {
    if (!this.apiKey) throw new LLMRequestError('chưa nhập API key');
    const data = await this._post(
      `${this.baseUrl}/chat/completions`,
      { Authorization: `Bearer ${this.apiKey}` },
      { model: this.model, messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' } }
    );
    return data?.choices?.[0]?.message?.content || '';
  }
}

export class LLMProviderFactory {
  static create(config = { type: 'demo' }) {
    switch (config.type) {
      case 'server':
        return new ServerGeminiProvider({ accessCode: config.apiKey, onFallback: config.onFallback });
      case 'gemini':
        return new GeminiLLMProvider({ apiKey: config.apiKey, model: config.model, onFallback: config.onFallback });
      case 'openai':
      case 'ollama':
        return new OpenAICompatibleProvider({
          baseUrl: config.baseUrl || (config.type === 'ollama' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1'),
          apiKey: config.type === 'ollama' ? 'ollama' : config.apiKey || '',
          model: config.model || (config.type === 'ollama' ? 'qwen3.6:27b' : 'gpt-4o-mini'),
          onFallback: config.onFallback,
        });
      case 'demo':
      default:
        return new DemoRuleBasedProvider();
    }
  }
}

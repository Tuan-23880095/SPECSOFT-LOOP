import { IStepHandler } from '../../domain/contracts.js';
import { ArchitectureDesign, BusinessRule, StepPrompt, UseCaseSpec } from '../../domain/entities.js';
import { buildRisks, buildTestCases, coverGaps, numbered } from '../../domain/verification.js';

/**
 * State Pattern + Template Method cho 8 bước của SPECSOFT LOOP.
 * Mỗi StepHandler chịu trách nhiệm duy nhất cho 1 bước (Single Responsibility Principle).
 */
class BaseStepHandler extends IStepHandler {
  constructor(stepNumber, stepTitle, taskKey) {
    super();
    this._stepNumber = stepNumber;
    this._stepTitle = stepTitle;
    this._taskKey = taskKey;
  }

  get stepNumber() {
    return this._stepNumber;
  }

  get stepTitle() {
    return this._stepTitle;
  }

  async generatePrompt(session, llm) {
    const res = await llm.completeStructured(`step_${this._stepNumber}_prompt`, {
      rawIdea: session.rawIdea,
      document: session.document,
      stepNumber: this._stepNumber,
      stepTitle: this._stepTitle,
    });
    return new StepPrompt({
      stepNumber: this._stepNumber,
      stepTitle: this._stepTitle,
      question: res.question,
      explanation: res.explanation,
      options: res.options,
      allowCustom: true,
      recommendation: res.recommendation || null,
      extraQuestions: this.extraQuestions(),
    });
  }

  /** Câu hỏi phụ của bước; mặc định không có. */
  extraQuestions() {
    return [];
  }

  collectDecisions(prompt, answer) {
    return [
      {
        stepNumber: this._stepNumber,
        question: prompt.question,
        selectedKey: answer.selectedKey,
        selectedLabel: this.resolveSelectedLabel(prompt, answer),
        customText: answer.customText,
      },
    ];
  }

  resolveSelectedLabel(prompt, answer) {
    if (answer.selectedKey === 'D' && answer.customText) {
      return answer.customText;
    }
    const found = prompt.options.find((o) => o.key === answer.selectedKey);
    return found ? found.label : answer.customText || answer.selectedKey;
  }
}

const CLARIFICATIONS = Object.freeze([
  {
    id: 'specPurpose',
    question: 'Bạn muốn bản đặc tả cuối cùng để làm gì?',
    example: 'đủ rõ để giao cho AI hoặc nhóm lập trình triển khai.',
    options: [
      { key: 'A', label: 'Làm bản mẫu (prototype)' },
      { key: 'B', label: 'Triển khai thật' },
      { key: 'C', label: 'Báo cáo, thẩm định' },
      { key: 'D', label: 'Khác' },
    ],
  },
  {
    id: 'missingInfoPolicy',
    question: 'Khi thiếu thông tin, hệ thống nên làm gì?',
    example: 'hệ thống đưa ra 3 mức quy mô để chọn thay vì tự đoán.',
    options: [
      { key: 'A', label: 'Dừng và hỏi ngay' },
      { key: 'B', label: 'Đưa ra lựa chọn để bạn chọn' },
      { key: 'C', label: 'Tạo giả định tạm, có cảnh báo' },
      { key: 'D', label: 'Khác' },
    ],
  },
]);

export class Step1ClarifyIdea extends BaseStepHandler {
  constructor() {
    super(1, 'Làm rõ ý tưởng', 'clarify_idea');
  }

  extraQuestions() {
    return CLARIFICATIONS;
  }

  /** Các câu hỏi phụ đã được trả lời, kèm nhãn đã chọn. */
  _answeredExtras(answer) {
    return CLARIFICATIONS.filter((q) => answer.extraAnswers[q.id]).map((q) => {
      const { selectedKey, customText = '' } = answer.extraAnswers[q.id];
      return { ...q, selectedKey, customText, label: this.resolveSelectedLabel(q, { selectedKey, customText }) };
    });
  }

  collectDecisions(prompt, answer) {
    const extras = this._answeredExtras(answer).map((q) => ({
      stepNumber: 1,
      question: q.question,
      selectedKey: q.selectedKey,
      selectedLabel: q.label,
      customText: q.customText,
    }));
    return [...super.collectDecisions(prompt, answer), ...extras];
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    if (answer.understanding) session.document.understanding = answer.understanding;
    for (const extra of this._answeredExtras(answer)) {
      session.document[extra.id] = extra.label;
    }
    const res = await llm.completeStructured('step_1_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    session.document.projectTitle = res.projectTitle || session.document.projectTitle;
    session.document.scope = res.scope || chosen;
  }
}

export class Step2IdentifyActors extends BaseStepHandler {
  constructor() {
    super(2, 'Xác định người dùng', 'identify_actors');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_2_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    session.document.actors = res.actors || [chosen];
  }
}

export class Step3IdentifyFeatures extends BaseStepHandler {
  constructor() {
    super(3, 'Xác định chức năng', 'identify_features');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_3_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    session.document.features = res.features || [chosen];
  }
}

export class Step4ClarifyBusinessRules extends BaseStepHandler {
  constructor() {
    super(4, 'Làm rõ nghiệp vụ', 'clarify_rules');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_4_apply', {
      rawIdea: session.rawIdea,
      question: lastPrompt.question,
      chosen,
      document: session.document,
    });
    // Mã do ứng dụng đánh, để Use Case, rủi ro và test case luôn dẫn tới đúng quy tắc.
    res.rules.forEach((rule, i) => {
      session.document.addOrUpdateBusinessRule(new BusinessRule({ ...rule, id: numbered('BR', i), sourceStep: 4 }));
    });
  }
}

export class Step5ProposeArchitecture extends BaseStepHandler {
  constructor() {
    super(5, 'Đề xuất kiến trúc', 'propose_architecture');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_5_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    session.document.architectureChoice = res.architectureChoice || chosen;
    session.document.architectureRationale = res.architectureRationale || 'Phù hợp quy mô và khả năng bảo trì.';
    session.document.dataStorageChoice = res.dataStorageChoice || 'SQL (CSDL quan hệ) kết hợp JSON cho dữ liệu linh hoạt';
    session.document.architecture = new ArchitectureDesign(res);
  }
}

export class Step6BuildSpecification extends BaseStepHandler {
  constructor() {
    super(6, 'Xây dựng đặc tả', 'build_spec');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_6_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    const { document } = session;
    const ruleIds = new Set(document.businessRules.map((r) => r.id));
    document.detailLevel = chosen;
    document.useCases = res.useCases.map((u, i) => {
      const useCase = new UseCaseSpec({ ...u, id: numbered('UC', i) });
      useCase.ruleIds = useCase.ruleIds.filter((id) => ruleIds.has(id));
      return useCase;
    });
    document.apiEndpoints = res.apiEndpoints || [];
    document.uiScreens = res.uiScreens || [];
    document.nonFunctionalRequirements = res.nonFunctionalRequirements || [];
    await this._planVerification(session, llm);
  }

  /** Rủi ro và test case dựa trên quy tắc và Use Case vừa chốt, nên hỏi sau và hỏi cùng lúc. */
  async _planVerification({ document, rawIdea }, llm) {
    const [risks, tests] = await Promise.all(['plan_risks', 'plan_tests'].map((task) => llm.completeStructured(task, { rawIdea, document })));
    document.risks = buildRisks(document, risks.risks);
    document.testCases = buildTestCases(document, tests.testCases);
    coverGaps(document);
  }
}

export class Step7JudgeReview extends BaseStepHandler {
  constructor() {
    super(7, 'Kiểm tra và phản biện', 'judge_review');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    const res = await llm.completeStructured('step_7_apply', {
      rawIdea: session.rawIdea,
      chosen,
      document: session.document,
    });
    if (res.addedRule) {
      session.document.addOrUpdateBusinessRule(new BusinessRule({ ...res.addedRule, sourceStep: 7 }));
    }
    if (res.addedNfr) {
      session.document.nonFunctionalRequirements.push(res.addedNfr);
    }
    coverGaps(session.document);
  }
}

export class Step8FinalizeSpec extends BaseStepHandler {
  constructor() {
    super(8, 'Hoàn thiện', 'finalize');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
    if (chosen && answer.selectedKey === 'D') {
      session.document.nonFunctionalRequirements.push(`Ghi chú xuất bản: ${chosen}`);
    }
  }
}

/**
 * Factory Pattern: tạo và quản lý 8 StepHandlers.
 */
export class StepFactory {
  constructor(handlers = null) {
    const list = handlers || [
      new Step1ClarifyIdea(),
      new Step2IdentifyActors(),
      new Step3IdentifyFeatures(),
      new Step4ClarifyBusinessRules(),
      new Step5ProposeArchitecture(),
      new Step6BuildSpecification(),
      new Step7JudgeReview(),
      new Step8FinalizeSpec(),
    ];
    /** @type {Map<number, IStepHandler>} */
    this._map = new Map(list.map((h) => [h.stepNumber, h]));
  }

  getHandler(stepNumber) {
    const handler = this._map.get(stepNumber);
    if (!handler) {
      throw new Error(`Không tìm thấy StepHandler cho bước ${stepNumber}`);
    }
    return handler;
  }

  listSteps() {
    return Array.from(this._map.values()).map((h) => ({
      stepNumber: h.stepNumber,
      stepTitle: h.stepTitle,
    }));
  }
}

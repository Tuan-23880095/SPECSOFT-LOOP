import { IStepHandler } from '../../domain/contracts.js';
import { BusinessRule, StepPrompt, UseCaseSpec } from '../../domain/entities.js';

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
    });
  }

  resolveSelectedLabel(prompt, answer) {
    if (answer.selectedKey === 'D' && answer.customText) {
      return answer.customText;
    }
    const found = prompt.options.find((o) => o.key === answer.selectedKey);
    return found ? found.label : answer.customText || answer.selectedKey;
  }
}

export class Step1ClarifyIdea extends BaseStepHandler {
  constructor() {
    super(1, 'Làm rõ ý tưởng', 'clarify_idea');
  }

  async applyAnswer(session, answer, llm, lastPrompt) {
    const chosen = this.resolveSelectedLabel(lastPrompt, answer);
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
    const rule = new BusinessRule({
      id: res.ruleId || `BR-0${session.document.businessRules.length + 1}`,
      title: res.ruleTitle || 'Quy tắc nghiệp vụ cốt lõi',
      statement: res.statement || chosen,
      sourceStep: 4,
    });
    session.document.addOrUpdateBusinessRule(rule);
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
    session.document.useCases = (res.useCases || []).map((u) => new UseCaseSpec(u));
    session.document.apiEndpoints = res.apiEndpoints || [];
    session.document.uiScreens = res.uiScreens || [];
    session.document.nonFunctionalRequirements = res.nonFunctionalRequirements || [];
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

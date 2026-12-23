import { NeedProfile } from './needs.js';

/**
 * Domain Entities & Value Objects cho SPECSOFT LOOP.
 * Không phụ thuộc framework, browser API hay database.
 */

export const SessionStatus = Object.freeze({
  IN_PROGRESS: 'IN_PROGRESS',
  REVIEWING: 'REVIEWING',
  FINALIZED: 'FINALIZED',
});

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** LLM thật có lúc trả chuỗi ở chỗ cần danh sách, hoặc lẫn phần tử rỗng. */
export const textList = (value) => (Array.isArray(value) ? value : [value]).map(text).filter(Boolean);

/** Danh sách có thứ tự: bỏ số AI tự đánh ("1. Mở") vì nơi hiển thị đã đánh số; "1.000 đồng" giữ nguyên. */
const orderedList = (value) => textList(value).map((item) => item.replace(/^(?:bước\s+)?\d+[.):]\s+/i, '')).filter(Boolean);
const objectList = (value) => (Array.isArray(value) ? value : []).filter((x) => x && typeof x === 'object');

export class BusinessRule {
  /**
   * @param {object} p
   * @param {string} [p.exception] Trường hợp được phép khác đi.
   * @param {string} [p.violation] Hệ thống phản ứng thế nào khi quy tắc bị vi phạm.
   * @param {string} [p.appliesTo] Chức năng chịu quy tắc này.
   */
  constructor({ id, title, statement, sourceStep, exception = '', violation = '', appliesTo = '' }) {
    this.id = id;
    this.title = title;
    this.statement = statement;
    this.sourceStep = sourceStep;
    this.exception = text(exception);
    this.violation = text(violation);
    this.appliesTo = text(appliesTo);
  }
}

export class UseCaseSpec {
  constructor({ id, name, actor, trigger, mainFlow, acceptanceCriteria = [], preconditions = [], exceptionFlows = [], postconditions = [], ruleIds = [] }) {
    this.id = id;
    this.name = name;
    this.actor = actor;
    this.trigger = trigger;
    this.mainFlow = mainFlow;
    this.acceptanceCriteria = acceptanceCriteria;
    this.preconditions = textList(preconditions);
    this.exceptionFlows = textList(exceptionFlows);
    this.postconditions = textList(postconditions);
    this.ruleIds = textList(ruleIds);
  }
}

/** Phần kiến trúc đủ cụ thể để bắt tay vào làm: khối nào, dữ liệu nào, đi đường nào, đánh đổi gì. */
export class ArchitectureDesign {
  constructor({ components, entities, dataFlow, deployment, alternatives } = {}) {
    this.components = objectList(components)
      .map((c) => ({ name: text(c.name), responsibility: text(c.responsibility), dependsOn: textList(c.dependsOn) }))
      .filter((c) => c.name);
    this.entities = objectList(entities)
      .map((e) => ({ name: text(e.name), fields: textList(e.fields), relations: textList(e.relations) }))
      .filter((e) => e.name);
    this.dataFlow = orderedList(dataFlow);
    this.deployment = textList(deployment);
    this.alternatives = objectList(alternatives)
      .map((a) => ({ option: text(a.option), reason: text(a.reason) }))
      .filter((a) => a.option);
  }
}

export const RiskLevel = Object.freeze({ HIGH: 'HIGH', MEDIUM: 'MEDIUM', LOW: 'LOW' });

/** Thang 1 đến 3; giá trị lạ được đưa về mức giữa để không làm lệch bảng rủi ro. */
const toScale = (value) => ([1, 2, 3].includes(Number(value)) ? Number(value) : 2);

export class Risk {
  constructor({ id, title, category, probability, impact, mitigation, contingency, owner, refs }) {
    this.id = id;
    this.title = text(title);
    this.category = text(category);
    this.probability = toScale(probability);
    this.impact = toScale(impact);
    this.mitigation = text(mitigation);
    this.contingency = text(contingency);
    this.owner = text(owner);
    this.refs = textList(refs);
  }

  /** Điểm và mức luôn do mã tính, không lấy từ AI. */
  get score() {
    return this.probability * this.impact;
  }

  get level() {
    if (this.score >= 6) return RiskLevel.HIGH;
    return this.score >= 3 ? RiskLevel.MEDIUM : RiskLevel.LOW;
  }
}

export class TestCase {
  /** @param {{ refs?: string[], derived?: boolean }} p `refs` là mã BR/UC được kiểm; `derived` là khung tự sinh để không sót yêu cầu. */
  constructor({ id, title, type, priority, refs, precondition, data, steps, expected, derived = false }) {
    this.id = id;
    this.title = text(title);
    this.type = text(type) || 'Chức năng';
    this.priority = ['HIGH', 'MEDIUM', 'LOW'].includes(priority) ? priority : 'MEDIUM';
    this.refs = textList(refs);
    this.precondition = text(precondition);
    this.data = text(data);
    this.steps = orderedList(steps);
    this.expected = text(expected);
    this.derived = derived === true;
  }
}

export class Decision {
  constructor({ stepNumber, question, selectedKey, selectedLabel, customText = '', timestamp = new Date().toISOString() }) {
    this.stepNumber = stepNumber;
    this.question = question;
    this.selectedKey = selectedKey;
    this.selectedLabel = selectedLabel;
    this.customText = customText;
    this.timestamp = timestamp;
  }
}

export class JudgeIssue {
  constructor({ id, judgeName, severity, targetRef, description, suggestion, status = 'OPEN' }) {
    this.id = id;
    this.judgeName = judgeName;
    this.severity = severity; // 'HIGH' | 'MEDIUM' | 'LOW'
    this.targetRef = targetRef; // e.g., 'BR-01', 'UC-02', 'ARCH-01'
    this.description = description;
    this.suggestion = suggestion;
    this.status = status; // 'OPEN' | 'RESOLVED'
  }
}

/** Kết quả vòng 1: cách hệ thống đang hiểu ý tưởng, để người dùng xác nhận hoặc sửa. */
export class IdeaAnalysis {
  constructor({ summary = '', problems = [], confidence = 'MEDIUM', topics = [] } = {}) {
    this.summary = summary;
    this.problems = problems;
    this.confidence = ['LOW', 'MEDIUM', 'HIGH'].includes(confidence) ? confidence : 'MEDIUM';
    this.topics = topics;
  }
}

/** Ảnh chụp bất biến của bản đặc tả tại một thời điểm. */
export class SpecVersion {
  constructor({ number, label, document, decisionCount, createdAt = new Date().toISOString() }) {
    this.number = number;
    this.label = label;
    this.document = document;
    this.decisionCount = decisionCount;
    this.createdAt = createdAt;
  }
}

export class StepPrompt {
  constructor({
    stepNumber,
    stepTitle,
    question,
    explanation,
    options,
    allowCustom = true,
    recommendation = null,
    extraQuestions = [],
  }) {
    this.stepNumber = stepNumber;
    this.stepTitle = stepTitle;
    this.question = question;
    this.explanation = explanation;
    // Array<{ key: 'A'|'B'|'C'|'D', label: string, example?: string, supports?: Record<string, string>, match?: number, fit?: string, pros?: string, cons?: string }>
    this.options = options;
    this.allowCustom = allowCustom;
    this.recommendation = recommendation; // { key: string, reason: string, personalized?: boolean } | null
    this.extraQuestions = extraQuestions; // Array<{ id, question, example, options }>
  }
}

export class UserAnswer {
  /**
   * @param {object} p
   * @param {string} p.selectedKey
   * @param {string} [p.customText]
   * @param {string} [p.understanding] Phần hiểu ý tưởng đã được người dùng xác nhận (bước 1).
   * @param {Record<string, { selectedKey: string, customText?: string }>} [p.extraAnswers] Trả lời cho extraQuestions, theo id.
   */
  constructor({ selectedKey, customText = '', understanding = '', extraAnswers = {} }) {
    this.selectedKey = selectedKey;
    this.customText = customText.trim();
    this.understanding = understanding.trim();
    this.extraAnswers = extraAnswers;
  }
}

export class SpecDocument {
  constructor(initial = {}) {
    this.projectTitle = initial.projectTitle || 'Hệ thống phần mềm chưa đặt tên';
    this.rawIdea = initial.rawIdea || '';
    this.understanding = initial.understanding || '';
    this.keyProblems = initial.keyProblems || [];
    this.specPurpose = initial.specPurpose || '';
    this.missingInfoPolicy = initial.missingInfoPolicy || '';
    this.customerNeeds = initial.customerNeeds || []; // NeedProfile.toSpec()
    this.clarifications = initial.clarifications || []; // { topic, label, text }[]
    this.scope = initial.scope || '';
    this.actors = initial.actors || [];
    this.features = initial.features || [];
    this.businessRules = (initial.businessRules || []).map((r) => new BusinessRule(r));
    this.architectureChoice = initial.architectureChoice || '';
    this.architectureRationale = initial.architectureRationale || '';
    this.dataStorageChoice = initial.dataStorageChoice || '';
    this.architecture = new ArchitectureDesign(initial.architecture);
    this.detailLevel = initial.detailLevel || '';
    this.useCases = (initial.useCases || []).map((u) => new UseCaseSpec(u));
    this.apiEndpoints = initial.apiEndpoints || [];
    this.uiScreens = initial.uiScreens || [];
    this.nonFunctionalRequirements = initial.nonFunctionalRequirements || [];
    this.risks = (initial.risks || []).map((r) => new Risk(r));
    this.testCases = (initial.testCases || []).map((t) => new TestCase(t));
  }

  addOrUpdateBusinessRule(rule) {
    const idx = this.businessRules.findIndex((r) => r.id === rule.id);
    const entity = rule instanceof BusinessRule ? rule : new BusinessRule(rule);
    if (idx >= 0) {
      this.businessRules[idx] = entity;
    } else {
      this.businessRules.push(entity);
    }
  }
}

export class SpecSession {
  constructor({
    id,
    rawIdea,
    currentStep = 1,
    status = SessionStatus.IN_PROGRESS,
    document = null,
    decisions = [],
    judgeIssues = [],
    judgeRounds = 0,
    analysis = null,
    needs = null,
    versions = [],
    createdAt = new Date().toISOString(),
    updatedAt = new Date().toISOString(),
  }) {
    this.id = id;
    this.rawIdea = rawIdea;
    this.currentStep = currentStep;
    this.status = status;
    this.document = document instanceof SpecDocument ? document : new SpecDocument(document || { rawIdea });
    this.decisions = decisions.map((d) => (d instanceof Decision ? d : new Decision(d)));
    this.judgeIssues = judgeIssues.map((i) => (i instanceof JudgeIssue ? i : new JudgeIssue(i)));
    this.judgeRounds = judgeRounds;
    this.analysis = analysis ? new IdeaAnalysis(analysis) : null;
    this.needs = new NeedProfile(needs || {});
    this.versions = versions.map((v) => new SpecVersion(v));
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  recordDecision(decision) {
    const entity = decision instanceof Decision ? decision : new Decision(decision);
    this.decisions.push(entity);
    this.updatedAt = new Date().toISOString();
  }

  /** Lưu ảnh chụp bản đặc tả hiện tại thành một phiên bản mới. */
  recordVersion(label) {
    const version = new SpecVersion({
      number: this.versions.length + 1,
      label,
      document: JSON.parse(JSON.stringify(this.document)),
      decisionCount: this.decisions.length,
    });
    this.versions.push(version);
    return version;
  }

  /** Dựng lại phiên làm việc đúng như tại phiên bản `number`, chỉ để đọc/xuất. */
  atVersion(number) {
    const version = this.versions.find((v) => v.number === number);
    if (!version) return null;
    return new SpecSession({
      ...this,
      document: JSON.parse(JSON.stringify(version.document)),
      decisions: this.decisions.slice(0, version.decisionCount),
      versions: [],
    });
  }

  setJudgeIssues(issues) {
    this.judgeIssues = issues.map((i) => (i instanceof JudgeIssue ? i : new JudgeIssue(i)));
    // AI tự đặt mã nên có thể trùng hoặc thiếu; mã phải là duy nhất thì mới xử lý đúng vấn đề được chọn.
    const used = new Set();
    for (const issue of this.judgeIssues) {
      const base = issue.id || 'AI';
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      issue.id = id;
    }
    this.judgeRounds += 1;
    this.updatedAt = new Date().toISOString();
  }

  resolveIssue(issueId) {
    const issue = this.judgeIssues.find((i) => i.id === issueId);
    if (issue) {
      issue.status = 'RESOLVED';
      this.updatedAt = new Date().toISOString();
    }
    return issue;
  }

  hasOpenHighIssues() {
    return this.judgeIssues.some((i) => i.status === 'OPEN' && i.severity === 'HIGH');
  }
}

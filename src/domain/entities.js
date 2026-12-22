/**
 * Domain Entities & Value Objects cho SPECSOFT LOOP.
 * Không phụ thuộc framework, browser API hay database.
 */

export const SessionStatus = Object.freeze({
  IN_PROGRESS: 'IN_PROGRESS',
  REVIEWING: 'REVIEWING',
  FINALIZED: 'FINALIZED',
});

export class BusinessRule {
  constructor({ id, title, statement, sourceStep }) {
    this.id = id;
    this.title = title;
    this.statement = statement;
    this.sourceStep = sourceStep;
  }
}

export class UseCaseSpec {
  constructor({ id, name, actor, trigger, mainFlow, acceptanceCriteria = [] }) {
    this.id = id;
    this.name = name;
    this.actor = actor;
    this.trigger = trigger;
    this.mainFlow = mainFlow;
    this.acceptanceCriteria = acceptanceCriteria;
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

export class StepPrompt {
  constructor({ stepNumber, stepTitle, question, explanation, options, allowCustom = true }) {
    this.stepNumber = stepNumber;
    this.stepTitle = stepTitle;
    this.question = question;
    this.explanation = explanation;
    this.options = options; // Array<{ key: 'A'|'B'|'C'|'D', label: string, example?: string }>
    this.allowCustom = allowCustom;
  }
}

export class UserAnswer {
  constructor({ selectedKey, customText = '' }) {
    this.selectedKey = selectedKey;
    this.customText = customText.trim();
  }
}

export class SpecDocument {
  constructor(initial = {}) {
    this.projectTitle = initial.projectTitle || 'Hệ thống phần mềm chưa đặt tên';
    this.rawIdea = initial.rawIdea || '';
    this.scope = initial.scope || '';
    this.actors = initial.actors || [];
    this.features = initial.features || [];
    this.businessRules = (initial.businessRules || []).map((r) => new BusinessRule(r));
    this.architectureChoice = initial.architectureChoice || '';
    this.architectureRationale = initial.architectureRationale || '';
    this.dataStorageChoice = initial.dataStorageChoice || '';
    this.useCases = (initial.useCases || []).map((u) => new UseCaseSpec(u));
    this.apiEndpoints = initial.apiEndpoints || [];
    this.uiScreens = initial.uiScreens || [];
    this.nonFunctionalRequirements = initial.nonFunctionalRequirements || [];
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
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  recordDecision(decision) {
    const entity = decision instanceof Decision ? decision : new Decision(decision);
    this.decisions.push(entity);
    this.updatedAt = new Date().toISOString();
  }

  setJudgeIssues(issues) {
    this.judgeIssues = issues.map((i) => (i instanceof JudgeIssue ? i : new JudgeIssue(i)));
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

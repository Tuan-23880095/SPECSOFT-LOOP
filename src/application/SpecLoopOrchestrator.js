import { SessionStatus, SpecSession } from '../domain/entities.js';

/**
 * Application Service điều phối vòng lặp SPECSOFT LOOP.
 * Tuân thủ Dependency Inversion Principle (DIP): chỉ nhận abstractions qua constructor.
 */
export class SpecLoopOrchestrator {
  /**
   * @param {object} deps
   * @param {import('../domain/contracts.js').ISpecRepository} deps.repository
   * @param {import('../domain/contracts.js').ILLMProvider} deps.llmProvider
   * @param {import('./steps/StepHandlers.js').StepFactory} deps.stepFactory
   * @param {import('./judges/AIJudges.js').JudgeRegistry} deps.judgeRegistry
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../domain/contracts.js').ISpecExporter} deps.exporter
   */
  constructor({ repository, llmProvider, stepFactory, judgeRegistry, eventBus, exporter }) {
    this.repo = repository;
    this.llm = llmProvider;
    this.stepFactory = stepFactory;
    this.judgeRegistry = judgeRegistry;
    this.eventBus = eventBus;
    this.exporter = exporter;
    /** @type {Map<string, import('../domain/entities.js').StepPrompt>} */
    this._promptCache = new Map();
  }

  async startSession(rawIdea) {
    if (!rawIdea || !rawIdea.trim()) {
      throw new Error('Ý tưởng phần mềm không được để trống.');
    }
    const id = `spec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const session = new SpecSession({ id, rawIdea: rawIdea.trim(), currentStep: 1 });
    await this.repo.save(session);
    const prompt = await this.getCurrentPrompt(session.id);
    this.eventBus.publish('session:started', { session, prompt });
    return { session, prompt };
  }

  async getCurrentPrompt(sessionId) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);
    const handler = this.stepFactory.getHandler(session.currentStep);
    const prompt = await handler.generatePrompt(session, this.llm);
    this._promptCache.set(`${sessionId}:${session.currentStep}`, prompt);
    return prompt;
  }

  async submitAnswer(sessionId, userAnswer) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);

    const stepNum = session.currentStep;
    const handler = this.stepFactory.getHandler(stepNum);
    const cacheKey = `${sessionId}:${stepNum}`;
    const lastPrompt = this._promptCache.get(cacheKey) || (await handler.generatePrompt(session, this.llm));

    await handler.applyAnswer(session, userAnswer, this.llm, lastPrompt);
    const selectedLabel = handler.resolveSelectedLabel(lastPrompt, userAnswer);
    session.recordDecision({
      stepNumber: stepNum,
      question: lastPrompt.question,
      selectedKey: userAnswer.selectedKey,
      selectedLabel,
      customText: userAnswer.customText,
    });

    if (stepNum < 8) {
      session.currentStep = stepNum + 1;
    }
    if (session.currentStep === 7) {
      session.status = SessionStatus.REVIEWING;
    } else if (stepNum === 8) {
      session.status = SessionStatus.FINALIZED;
    }

    await this.repo.save(session);
    this.eventBus.publish('spec:updated', { session, stepCompleted: stepNum });

    const nextPrompt = session.status === SessionStatus.FINALIZED ? null : await this.getCurrentPrompt(sessionId);
    return { session, nextPrompt };
  }

  async runJudges(sessionId) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);

    const judges = this.judgeRegistry.getAll();
    const results = await Promise.all(judges.map((j) => j.evaluate(session.document, this.llm)));
    const allIssues = results.flat();
    session.setJudgeIssues(allIssues);
    session.status = SessionStatus.REVIEWING;
    await this.repo.save(session);

    this.eventBus.publish('judges:completed', { session, issues: allIssues });
    return { session, issues: allIssues };
  }

  async resolveIssue(sessionId, issueId, fixNote = '') {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);
    const issue = session.resolveIssue(issueId);
    if (!issue) throw new Error(`Không tìm thấy vấn đề ${issueId}`);

    if (fixNote && fixNote.trim()) {
      session.document.addOrUpdateBusinessRule({
        id: `BR-FIX-${issueId}`,
        title: `Khắc phục ${issueId}`,
        statement: fixNote.trim(),
        sourceStep: 7,
      });
    }
    await this.repo.save(session);
    this.eventBus.publish('issue:resolved', { session, issue });
    return session;
  }

  async finalizeSpec(sessionId) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);
    session.currentStep = 8;
    session.status = SessionStatus.FINALIZED;
    await this.repo.save(session);
    const markdown = this.exporter.export(session);
    this.eventBus.publish('spec:finalized', { session, markdown });
    return { session, markdown };
  }
}

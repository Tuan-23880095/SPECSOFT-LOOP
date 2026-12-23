import { SessionStatus, SpecSession } from '../domain/entities.js';
import { coverGaps } from '../domain/verification.js';
import { IdeaAnalyzer } from './IdeaAnalyzer.js';
import { NeedAdvisor } from './needs/NeedAdvisor.js';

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
   * @param {IdeaAnalyzer} [deps.ideaAnalyzer]
   * @param {NeedAdvisor} [deps.needAdvisor]
   */
  constructor({ repository, llmProvider, stepFactory, judgeRegistry, eventBus, exporter, ideaAnalyzer = new IdeaAnalyzer(), needAdvisor = new NeedAdvisor() }) {
    this.repo = repository;
    this.llm = llmProvider;
    this.stepFactory = stepFactory;
    this.judgeRegistry = judgeRegistry;
    this.eventBus = eventBus;
    this.exporter = exporter;
    this.ideaAnalyzer = ideaAnalyzer;
    this.needAdvisor = needAdvisor;
    /** @type {Map<string, import('../domain/entities.js').StepPrompt>} */
    this._promptCache = new Map();
  }

  /**
   * Phân tích ý tưởng và mở phiên mới. Nếu `reuseSessionId` còn ở bước 1 và chưa có
   * quyết định nào thì phân tích lại ngay trên phiên đó, không tạo thêm dự án trùng.
   */
  async startSession(rawIdea, { reuseSessionId = null } = {}) {
    if (!rawIdea || !rawIdea.trim()) {
      throw new Error('Ý tưởng phần mềm không được để trống.');
    }
    const previous = reuseSessionId ? await this.repo.findById(reuseSessionId) : null;
    const canReuse = previous && previous.currentStep === 1 && previous.decisions.length === 0;
    const id = canReuse ? previous.id : `spec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const session = new SpecSession({ id, rawIdea: rawIdea.trim(), currentStep: 1 });
    session.analysis = await this.ideaAnalyzer.analyze(session.rawIdea, this.llm);
    session.document.understanding = session.analysis.summary;
    session.document.keyProblems = session.analysis.problems;
    await this.needAdvisor.begin(session, this.llm);
    await this.repo.save(session);
    const prompt = await this.getCurrentPrompt(session.id);
    this.eventBus.publish('session:started', { session, prompt });
    return { session, prompt };
  }

  async getSession(sessionId) {
    return this.repo.findById(sessionId);
  }

  async listSessions() {
    const sessions = await this.repo.listAll();
    return sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getCurrentPrompt(sessionId) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);
    const handler = this.stepFactory.getHandler(session.currentStep);
    const prompt = await handler.generatePrompt(session, this.llm);
    this._promptCache.set(`${sessionId}:${session.currentStep}`, prompt);
    return this.needAdvisor.advise(prompt, session.needs);
  }

  /** Trả lời câu hỏi tư vấn đang chờ, rồi chọn câu kế tiếp. */
  async answerConsult(sessionId, answer, draft) {
    return this._updateNeeds(sessionId, draft, (session) => this.needAdvisor.answer(session, answer, this.llm));
  }

  /** Khách nói thêm bằng lời tự do. `result` là số tín hiệu mới đọc được. */
  async addStatement(sessionId, text, draft) {
    return this._updateNeeds(sessionId, draft, (session) => this.needAdvisor.addStatement(session, text, this.llm));
  }

  async confirmNeed(sessionId, { dimension, value }, draft) {
    return this._updateNeeds(sessionId, draft, (session) => this.needAdvisor.confirm(session, dimension, value, this.llm));
  }

  async skipConsult(sessionId, draft) {
    return this._updateNeeds(sessionId, draft, (session) => this.needAdvisor.skip(session));
  }

  /**
   * Cập nhật hồ sơ mong muốn rồi xếp hạng lại phương án của câu hỏi hiện tại.
   * `draft.understanding` là phần hiểu ý tưởng khách đang sửa dở, lưu cùng để không bị mất.
   */
  async _updateNeeds(sessionId, { understanding = '' } = {}, change) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);
    if (understanding.trim()) session.document.understanding = understanding.trim();
    const result = await change(session);
    await this.repo.save(session);
    const cached = this._promptCache.get(`${sessionId}:${session.currentStep}`);
    const prompt = cached ? this.needAdvisor.advise(cached, session.needs) : await this.getCurrentPrompt(sessionId);
    this.eventBus.publish('needs:updated', { session, prompt });
    return { session, prompt, result };
  }

  async submitAnswer(sessionId, userAnswer) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new Error(`Không tìm thấy phiên ${sessionId}`);

    const stepNum = session.currentStep;
    const handler = this.stepFactory.getHandler(stepNum);
    const cacheKey = `${sessionId}:${stepNum}`;
    const lastPrompt = this._promptCache.get(cacheKey) || (await handler.generatePrompt(session, this.llm));

    await handler.applyAnswer(session, userAnswer, this.llm, lastPrompt);
    for (const decision of handler.collectDecisions(lastPrompt, userAnswer)) {
      session.recordDecision(decision);
    }
    if (stepNum === 1) {
      for (const a of session.needs.asked) session.recordDecision({ ...a, stepNumber: 1 });
    }
    await this.needAdvisor.learnFromChoice(session, lastPrompt, userAnswer, this.llm);
    session.recordVersion(`Hoàn thành bước ${stepNum}: ${handler.stepTitle}`);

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
      coverGaps(session.document);
      session.recordVersion(`Khắc phục vấn đề ${issueId} từ AI Judge`);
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

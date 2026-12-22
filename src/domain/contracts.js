/**
 * Domain Contracts (Interfaces) — áp dụng nguyên lý:
 * - Interface Segregation Principle (ISP): tách nhỏ interface theo từng vai trò.
 * - Dependency Inversion Principle (DIP): tầng Application chỉ phụ thuộc các abstraction này.
 */

export class IStepHandler {
  /** @returns {number} */
  get stepNumber() {
    throw new Error('IStepHandler.stepNumber must be implemented');
  }

  /** @returns {string} */
  get stepTitle() {
    throw new Error('IStepHandler.stepTitle must be implemented');
  }

  /**
   * Sinh câu hỏi và các phương án lựa chọn (A/B/C/D) cho bước hiện tại.
   * @param {import('./entities.js').SpecSession} session
   * @param {ILLMProvider} llm
   * @returns {Promise<import('./entities.js').StepPrompt>}
   */
  async generatePrompt(session, llm) {
    throw new Error('IStepHandler.generatePrompt must be implemented');
  }

  /**
   * Áp dụng lựa chọn của người dùng để cập nhật SpecDocument.
   * @param {import('./entities.js').SpecSession} session
   * @param {import('./entities.js').UserAnswer} answer
   * @param {ILLMProvider} llm
   * @returns {Promise<void>}
   */
  async applyAnswer(session, answer, llm) {
    throw new Error('IStepHandler.applyAnswer must be implemented');
  }

  /**
   * Liệt kê các quyết định cần ghi vào Decision Trace cho câu trả lời này.
   * @param {import('./entities.js').StepPrompt} prompt
   * @param {import('./entities.js').UserAnswer} answer
   * @returns {object[]}
   */
  collectDecisions(prompt, answer) {
    throw new Error('IStepHandler.collectDecisions must be implemented');
  }
}

export class IAIJudge {
  /** @returns {string} */
  get judgeName() {
    throw new Error('IAIJudge.judgeName must be implemented');
  }

  /** @returns {string} */
  get focusArea() {
    throw new Error('IAIJudge.focusArea must be implemented');
  }

  /**
   * Đánh giá độc lập chỉ dựa trên SpecDocument (không đọc lịch sử chat tán gẫu).
   * @param {import('./entities.js').SpecDocument} document
   * @param {ILLMProvider} llm
   * @returns {Promise<import('./entities.js').JudgeIssue[]>}
   */
  async evaluate(document, llm) {
    throw new Error('IAIJudge.evaluate must be implemented');
  }
}

export class ILLMProvider {
  /** @returns {string} */
  get providerName() {
    throw new Error('ILLMProvider.providerName must be implemented');
  }

  /**
   * Sinh dữ liệu JSON có cấu trúc từ ngữ cảnh hệ thống.
   * @param {string} taskType
   * @param {object} payload
   * @returns {Promise<object>}
   */
  async completeStructured(taskType, payload) {
    throw new Error('ILLMProvider.completeStructured must be implemented');
  }
}

export class IQuestionStrategy {
  /** @returns {string} */
  get key() {
    throw new Error('IQuestionStrategy.key must be implemented');
  }

  /**
   * Đề xuất câu hỏi tư vấn kế tiếp, hoặc null nếu chiến lược này chưa có gì đáng hỏi.
   * @param {import('./needs.js').NeedProfile} profile
   * @returns {{ strategy: string, topic: string, label: string, question: string, options: object[], why: string } | null}
   */
  propose(profile) {
    throw new Error('IQuestionStrategy.propose must be implemented');
  }
}

export class ISpecRepository {
  /** @param {import('./entities.js').SpecSession} session */
  async save(session) {
    throw new Error('ISpecRepository.save must be implemented');
  }

  /** @param {string} sessionId */
  async findById(sessionId) {
    throw new Error('ISpecRepository.findById must be implemented');
  }

  async listAll() {
    throw new Error('ISpecRepository.listAll must be implemented');
  }
}

export class ISpecExporter {
  /** @param {import('./entities.js').SpecSession} session */
  export(session) {
    throw new Error('ISpecExporter.export must be implemented');
  }
}

export class IIllustrator {
  /** @returns {string} */
  get id() {
    throw new Error('IIllustrator.id must be implemented');
  }

  /** @returns {string} */
  get title() {
    throw new Error('IIllustrator.title must be implemented');
  }

  /**
   * Bản đặc tả đã đủ dữ liệu để vẽ hình này chưa.
   * @param {import('./entities.js').SpecDocument} document
   * @returns {boolean}
   */
  canDraw(document) {
    throw new Error('IIllustrator.canDraw must be implemented');
  }

  /**
   * @param {import('./entities.js').SpecDocument} document
   * @returns {import('./Scene.js').Scene}
   */
  draw(document) {
    throw new Error('IIllustrator.draw must be implemented');
  }
}

export class ISceneRenderer {
  /**
   * @param {import('./Scene.js').Scene} scene
   * @returns {string}
   */
  render(scene) {
    throw new Error('ISceneRenderer.render must be implemented');
  }
}

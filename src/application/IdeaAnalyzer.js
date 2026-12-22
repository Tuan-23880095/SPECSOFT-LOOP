import { IdeaAnalysis } from '../domain/entities.js';

const asTextList = (value, max) =>
  (Array.isArray(value) ? value : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, max);

/**
 * Đọc ý tưởng thô và nói lại cách hệ thống đang hiểu, trước khi vào vòng hỏi đáp.
 * Kết quả từ LLM được chuẩn hóa ở đây nên phần còn lại không phải lo dữ liệu thiếu.
 */
export class IdeaAnalyzer {
  /**
   * @param {string} rawIdea
   * @param {import('../domain/contracts.js').ILLMProvider} llm
   */
  async analyze(rawIdea, llm) {
    const res = (await llm.completeStructured('analyze_idea', { rawIdea })) || {};
    return new IdeaAnalysis({
      summary: typeof res.summary === 'string' && res.summary.trim() ? res.summary.trim() : rawIdea,
      problems: asTextList(res.problems, 4),
      confidence: res.confidence,
      topics: asTextList(res.topics, 4),
    });
  }
}

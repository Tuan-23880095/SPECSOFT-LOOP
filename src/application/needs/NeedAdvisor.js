import { StepPrompt } from '../../domain/entities.js';
import { LIKELIHOOD_RATIO, NEED_DIMENSIONS, NeedProfile, NeedStatus, findDimension, isNeedValue } from '../../domain/needs.js';
import { fillTerms, lower, normalizeText, percent } from './language.js';
import { RotatingConductor } from './QuestionStrategies.js';

const OPTION_KEYS = ['A', 'B', 'C'];
/** Phương án khác chỉ thay đề xuất mặc định khi độ khớp hơn ít nhất chừng này. */
const MIN_ADVANTAGE = 0.05;


/**
 * Đọc lời khách, dự đoán mong muốn, chọn câu hỏi tư vấn kế tiếp và xếp hạng phương án.
 * Cách chọn câu hỏi do bộ điều phối truyền vào quyết định, phần đọc hiểu đi qua ILLMProvider.
 */
export class NeedAdvisor {
  /**
   * @param {object} [deps]
   * @param {{ next(profile: NeedProfile): object | null }} [deps.conductor]
   * @param {number} [deps.maxQuestions]
   */
  constructor({ conductor = new RotatingConductor(), maxQuestions = 4 } = {}) {
    this.conductor = conductor;
    this.maxQuestions = maxQuestions;
  }

  /** Bắt đầu hồ sơ từ ý tưởng ban đầu. */
  async begin(session, llm) {
    session.needs = new NeedProfile();
    await this._listen(session, session.rawIdea, llm);
    await this._planNext(session, llm);
    this._sync(session);
  }

  /** Khách nói thêm bằng lời tự do. Trả về số tín hiệu mới đọc được. */
  async addStatement(session, text, llm) {
    const count = await this._listen(session, text, llm);
    // Lời mới có thể đã trả lời câu đang chờ, nên chọn lại câu hỏi.
    if (session.needs.pending && count) await this._planNext(session, llm);
    this._sync(session);
    return count;
  }

  /**
   * Khách trả lời câu hỏi tư vấn đang chờ.
   * selectedKey: A/B/C theo phương án, 'D' kèm customText, hoặc 'UNSURE' khi khách chưa chắc.
   */
  async answer(session, { selectedKey, customText = '' }, llm) {
    const profile = session.needs;
    const { pending } = profile;
    if (!pending) throw new Error('Không có câu hỏi tư vấn đang chờ.');
    const option = pending.options.find((o) => o.key === selectedKey);
    if (!option && selectedKey !== 'UNSURE' && !(selectedKey === 'D' && customText.trim())) {
      throw new Error('Câu trả lời tư vấn không hợp lệ.');
    }
    profile.asked.push({
      topic: pending.topic,
      strategy: pending.strategy,
      question: pending.question,
      selectedKey,
      selectedLabel: option?.label || customText.trim() || 'Chưa chắc, cần tư vấn',
      customText: option ? '' : customText.trim(),
    });
    if (option) {
      for (const [dimension, value] of Object.entries(option.evidence || {})) {
        profile.addEvidence({ dimension, value, kind: 'answer', quote: option.label });
      }
      if (option.record) profile.addRequirement({ topic: pending.topic, label: pending.label, text: option.label });
    } else if (selectedKey === 'D') {
      profile.addRequirement({ topic: pending.topic, label: pending.label, text: customText.trim() });
      await this._listen(session, customText, llm);
    }
    await this._planNext(session, llm);
    this._sync(session);
  }

  /** Khách xác nhận hoặc sửa một dự đoán. */
  async confirm(session, dimension, value, llm) {
    if (!isNeedValue(dimension, value)) throw new Error(`Không có cách hiểu ${dimension}/${value}`);
    session.needs.addEvidence({ dimension, value, kind: 'confirm', quote: 'Khách xác nhận trực tiếp' });
    if (session.needs.pending) await this._planNext(session, llm);
    this._sync(session);
  }

  /** Khách muốn dừng phần tư vấn và đi tiếp. */
  skip(session) {
    session.needs.pending = null;
  }

  /** Lựa chọn ở các bước cũng cho biết thêm về mong muốn của khách. */
  async learnFromChoice(session, prompt, answer, llm) {
    if (answer.selectedKey === 'D') {
      if (answer.customText) await this._listen(session, answer.customText, llm);
    } else {
      const option = prompt.options.find((o) => o.key === answer.selectedKey);
      const accepted = this.advise(prompt, session.needs).recommendation?.key === answer.selectedKey;
      for (const [dimension, value] of this._supports(option)) {
        const direct = findDimension(dimension).askedAtStep === prompt.stepNumber;
        // Bấm theo đề xuất không phải bằng chứng độc lập; tính vào thì dự đoán sẽ tự củng cố chính nó.
        if (!direct && accepted) continue;
        session.needs.addEvidence({
          dimension,
          value,
          kind: direct ? 'answer' : 'signal',
          strength: 'weak',
          quote: `lựa chọn ở bước ${prompt.stepNumber}`,
        });
      }
    }
    session.needs.pending = null;
    this._sync(session);
  }

  /**
   * Xếp hạng phương án theo độ khớp với dự đoán và đổi đề xuất nếu có căn cứ.
   * Độ khớp = trung bình xác suất các mong muốn mà phương án phục vụ; điều phương án
   * không nhắc tới được tính ở mức trung lập (chia đều).
   */
  advise(prompt, profile) {
    const supports = new Map(prompt.options.map((o) => [o.key, new Map(this._supports(o))]));
    const known = new Set(profile.evidence.map((e) => e.dimension));
    const dimensions = NEED_DIMENSIONS.filter((d) => known.has(d.key) && [...supports.values()].some((s) => s.has(d.key)));
    if (!dimensions.length) return prompt;

    const scores = new Map();
    for (const option of prompt.options) {
      const own = supports.get(option.key);
      if (!own.size) continue;
      const total = dimensions.reduce(
        (sum, d) => sum + (own.has(d.key) ? profile.probabilityOf(d.key, own.get(d.key)) : 1 / d.values.length),
        0
      );
      scores.set(option.key, total / dimensions.length);
    }
    const matched = (key) =>
      dimensions.map((d) => profile.predict(d.key)).filter((p) => p.value && supports.get(key)?.get(p.dimension.key) === p.value.key);
    const [topKey, topScore] = [...scores].reduce((a, b) => (b[1] > a[1] ? b : a));
    const fallback = prompt.recommendation;
    const lead = topScore - (scores.get(fallback?.key) ?? 0);
    const key = fallback && (lead < MIN_ADVANTAGE || !matched(topKey).length) ? fallback.key : topKey;
    const because = matched(key).map(
      (p) => `${lower(p.dimension.label)}: ${lower(p.value.label)} (${p.status === NeedStatus.CONFIRMED ? 'khách đã xác nhận' : `dự đoán ${percent(p.probability)}`})`
    );
    // Không có mong muốn nào khớp rõ thì dự đoán chưa đủ căn cứ để tư vấn, giữ nguyên câu hỏi gốc.
    if (!because.length) return prompt;

    const reason = `Khớp với ${because.join('; ')}.`;
    return new StepPrompt({
      ...prompt,
      options: prompt.options.map((o) => (scores.has(o.key) ? { ...o, match: scores.get(o.key) } : o)),
      recommendation: { key, reason: key === fallback?.key ? `${reason} ${fallback.reason}` : reason, personalized: true },
    });
  }

  /** Các mong muốn mà phương án phục vụ, đã lọc bỏ giá trị lạ do AI trả về. */
  _supports(option) {
    return Object.entries(option?.supports || {}).filter(([d, v]) => isNeedValue(d, v));
  }

  async _listen(session, text, llm) {
    const profile = session.needs;
    const spoken = text.trim();
    if (!spoken) return 0;
    profile.statements.push(spoken);
    const res = await llm.completeStructured('extract_signals', {
      text: spoken,
      dimensions: NEED_DIMENSIONS.map(({ key, label, values }) => ({ key, label, values })),
    });
    const haystack = lower(normalizeText(spoken));
    /** Trong một lời nói, mỗi cách hiểu chỉ tính tín hiệu mạnh nhất, tránh đếm lặp cùng một ý. */
    const strongest = new Map();
    for (const s of Array.isArray(res?.signals) ? res.signals : []) {
      if (!s || !isNeedValue(s.dimension, s.value) || typeof s.quote !== 'string') continue;
      const quote = lower(normalizeText(s.quote));
      // Trích dẫn phải có thật trong lời khách, nếu không thì là AI tự thêm.
      if (!quote || !haystack.includes(quote)) continue;
      const strength = Object.hasOwn(LIKELIHOOD_RATIO, s.strength) ? s.strength : 'weak';
      const id = `${s.dimension}/${s.value}`;
      const old = strongest.get(id);
      if (!old || LIKELIHOOD_RATIO[strength] > LIKELIHOOD_RATIO[old.strength]) {
        strongest.set(id, { dimension: s.dimension, value: s.value, kind: 'signal', strength, quote: s.quote.trim() });
      }
    }
    return [...strongest.values()].filter((e) => profile.addEvidence(e)).length;
  }

  async _planNext(session, llm) {
    const profile = session.needs;
    const next = profile.asked.length < this.maxQuestions ? this.conductor.next(profile) : null;
    profile.pending = next ? await this._phrase(session, next, llm) : null;
  }

  /** Diễn đạt câu hỏi theo lĩnh vực và lời của khách; ý nghĩa từng phương án giữ nguyên. */
  async _phrase(session, question, llm) {
    const { statements, asked } = session.needs;
    const template = { question: question.question, options: question.options.map((o) => o.label) };
    const res = await llm.completeStructured('phrase_question', { rawIdea: session.rawIdea, statements, template });
    const usable = (t) => typeof t === 'string' && t.trim() && !/[{}]/.test(t);
    const ok = usable(res?.question) && Array.isArray(res.options) && res.options.length === template.options.length && res.options.every(usable);
    const text = ok ? res : { question: fillTerms(template.question), options: template.options.map((o) => fillTerms(o)) };
    return {
      ...question,
      number: asked.length + 1,
      question: text.question.trim(),
      options: question.options.map((o, i) => ({ ...o, key: OPTION_KEYS[i], label: text.options[i].trim() })),
    };
  }

  _sync(session) {
    session.document.customerNeeds = session.needs.toSpec();
    session.document.clarifications = session.needs.requirements;
  }
}

import { IQuestionStrategy } from '../../domain/contracts.js';
import { LIKELY_THRESHOLD, expectedInformationGain, findConflicts, findDimension } from '../../domain/needs.js';
import { findPhrase, lower, normalizeText, percent, phrasePattern } from './language.js';
import { CONFLICT_QUESTIONS, COVERAGE_WEIGHTS, NEED_QUESTIONS, SLOTS, VAGUE_TERMS } from './questionBank.js';

/**
 * Strategy Pattern: mỗi lớp là một cách nghĩ ra câu hỏi kế tiếp, học ý tưởng từ một nhóm
 * công trình (xem mục 8 tài liệu thiết kế) và tự viết lại, không chép mã.
 * propose() trả về câu hỏi, hoặc null khi cách đó chưa có gì đáng hỏi.
 */

const needTopic = (dimension) => `need:${dimension}`;

function needQuestion(strategy, dimension, why) {
  return { strategy, topic: needTopic(dimension), label: findDimension(dimension).label, ...NEED_QUESTIONS[dimension], why };
}

/** Soát mâu thuẫn trong những điều khách đã nói (ý tưởng tự soát lại của RequireCEG). */
export class ConflictStrategy extends IQuestionStrategy {
  get key() {
    return 'conflict';
  }

  propose(profile) {
    const split = Object.keys(NEED_QUESTIONS).find((d) => !profile.wasAsked(needTopic(d)) && this._opposed(profile, d));
    if (split) {
      const [a, b] = this._opposed(profile, split);
      return needQuestion(this.key, split, `Bạn vừa nói “${a.quote}” vừa nói “${b.quote}”, chưa rõ ý nào là chính.`);
    }
    const conflict = findConflicts(profile.toSpec()).find((c) => !profile.wasAsked(`conflict:${c.id}`));
    if (!conflict) return null;
    return { strategy: this.key, topic: `conflict:${conflict.id}`, label: conflict.label, ...CONFLICT_QUESTIONS[conflict.id], why: conflict.message };
  }

  /** Hai lời nói rõ ràng nhưng trái nhau về cùng một khía cạnh. */
  _opposed(profile, dimension) {
    const items = profile.evidence.filter((e) => e.dimension === dimension);
    if (items.some((e) => e.kind !== 'signal')) return null;
    const clear = items.filter((e) => e.strength !== 'weak');
    const other = clear.find((e) => e.value !== clear[0].value);
    return other ? [clear[0], other] : null;
  }
}

const VAGUE_PATTERNS = VAGUE_TERMS.map((t) => ({ ...t, pattern: phrasePattern(t.phrases) }));
/** Khách đã tự nói con số ngay sau từ mơ hồ thì không cần hỏi lại. */
const QUANTIFIED = /^[^.!?;]{0,30}?\d/u;

/** Bắt từ mơ hồ và hỏi lại bằng chính từ khách dùng (ý tưởng của Elicta). */
export class VagueTermStrategy extends IQuestionStrategy {
  get key() {
    return 'vague';
  }

  propose(profile) {
    for (const statement of profile.statements) {
      const text = normalizeText(statement);
      for (const { key, pattern, question, options } of VAGUE_PATTERNS) {
        if (profile.wasAsked(`vague:${key}`)) continue;
        const found = findPhrase(text, pattern);
        if (!found || QUANTIFIED.test(text.slice(found.end))) continue;
        const term = lower(found.quote);
        return {
          strategy: this.key,
          topic: `vague:${key}`,
          label: `Nghĩa của “${term}”`,
          question: question.replace('{term}', term),
          options,
          why: `“${term}” mỗi người hiểu một khác, nên cần một mốc cụ thể để sau này kiểm thử được.`,
        };
      }
    }
    return null;
  }
}

/** Chọn câu giúp giảm bất định nhiều nhất (Expected Information Gain: UoT, LearningToAsk, BED-LLM). */
export class InformationGainStrategy extends IQuestionStrategy {
  constructor({ enough = LIKELY_THRESHOLD } = {}) {
    super();
    this.enough = enough;
  }

  get key() {
    return 'gain';
  }

  propose(profile) {
    let best = null;
    for (const dimension of Object.keys(NEED_QUESTIONS)) {
      if (profile.wasAsked(needTopic(dimension))) continue;
      const distribution = profile.distribution(dimension);
      if (Math.max(...distribution) >= this.enough) continue;
      const gain = expectedInformationGain(distribution);
      if (!best || gain > best.gain + 1e-9) best = { dimension, gain };
    }
    return best && { ...needQuestion(this.key, best.dimension, this._explain(profile, best.dimension)), gain: best.gain };
  }

  _explain(profile, key) {
    const { dimension, distribution, value, quotes } = profile.predict(key);
    if (!value) return `Lời bạn nói chưa đủ để đoán “${lower(dimension.label)}”, và đây là điểm còn mơ hồ nhất.`;
    const second = dimension.values
      .map((v, i) => ({ v, p: distribution[i] }))
      .filter(({ v }) => v !== value)
      .reduce((a, b) => (b.p > a.p ? b : a));
    return `Từ “${quotes[0]}”, hệ thống nghiêng về “${value.label}” (${percent(Math.max(...distribution))}) nhưng chưa loại được “${second.v.label}” (${percent(second.p)}).`;
  }
}

/** Hỏi mục quan trọng nhất còn trống trong đặc tả (ý tưởng độ phủ của PMAgent và cây khái niệm của OntoAgent). */
export class CoverageStrategy extends IQuestionStrategy {
  get key() {
    return 'coverage';
  }

  propose(profile) {
    const next = Object.entries(COVERAGE_WEIGHTS)
      .filter(([item]) => (NEED_QUESTIONS[item] || SLOTS[item]) && !isCovered(profile, item) && !profile.wasAsked(topicOf(item)))
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!next) return null;
    const why = 'Bản đặc tả còn trống mục này, và đây là mục có trọng số cao nhất trong các mục chưa rõ.';
    return NEED_QUESTIONS[next]
      ? needQuestion(this.key, next, why)
      : { strategy: this.key, topic: topicOf(next), ...SLOTS[next], why };
  }
}

const topicOf = (item) => (SLOTS[item] ? `slot:${item}` : needTopic(item));

function isCovered(profile, item) {
  if (SLOTS[item]) return profile.requirements.some((r) => r.topic === topicOf(item));
  return Boolean(profile.predict(item).value);
}

/** Tỉ lệ phần đặc tả đã rõ, 0..1, theo COVERAGE_WEIGHTS. */
export function coverageScore(profile) {
  return Object.entries(COVERAGE_WEIGHTS).reduce((sum, [item, weight]) => sum + (isCovered(profile, item) ? weight : 0), 0);
}

/**
 * Điều phối luân phiên: các chiến lược xếp theo mức cấp thiết, chiến lược vừa hỏi phải
 * nhường lượt nếu chiến lược khác cũng có câu đáng hỏi. Nhờ vậy khách không bị vặn
 * liên tiếp một kiểu, mà câu gỡ mâu thuẫn vẫn được ưu tiên.
 * Độ phủ đứng trước Information Gain vì khách giả lập cho thấy: hỏi chỗ còn trống có ích
 * hơn hỏi lại chỗ đã đoán gần đúng (tests/evals/question_strategies.test.js).
 */
export class RotatingConductor {
  constructor(strategies = [new ConflictStrategy(), new CoverageStrategy(), new VagueTermStrategy(), new InformationGainStrategy()]) {
    this.strategies = strategies;
  }

  next(profile) {
    const last = profile.asked.at(-1)?.strategy;
    let repeated = null;
    for (const strategy of this.strategies) {
      const question = strategy.propose(profile);
      if (!question) continue;
      if (strategy.key !== last) return question;
      repeated = question;
    }
    return repeated;
  }
}

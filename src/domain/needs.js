/**
 * Mô hình dự đoán mong muốn của khách. Thuần toán và dữ liệu, không gọi AI hay trình duyệt.
 *
 * Mỗi khía cạnh có vài cách hiểu loại trừ nhau, xác suất ban đầu chia đều. Mỗi bằng chứng
 * (lời khách, câu trả lời, lựa chọn ở các bước) cập nhật xác suất theo định lý Bayes.
 * Các hệ số bên dưới là GIẢ ĐỊNH của nhóm thiết kế, chưa đo từ khách hàng thật.
 */

const value = (key, label) => Object.freeze({ key, label });

/** `askedAtStep`: khía cạnh đã có câu hỏi chính thức ở bước đó, nên phần tư vấn không hỏi trùng. */
export const NEED_DIMENSIONS = Object.freeze([
  { key: 'audience', label: 'Người sử dụng', values: [value('internal', 'Chỉ người trong tổ chức'), value('external', 'Có cả khách hàng, người bên ngoài')] },
  { key: 'priority', label: 'Ưu tiên lớn nhất', values: [value('speed', 'Có sớm, gọn, ít chi phí'), value('safety', 'Chặt chẽ, chính xác, an toàn'), value('ease', 'Dễ dùng, tiện cho người dùng')] },
  { key: 'motive', label: 'Điều muốn thay đổi', values: [value('paper', 'Bỏ sổ sách, file rời'), value('visibility', 'Nắm số liệu, báo cáo kịp thời'), value('service', 'Phục vụ và liên lạc nhanh hơn')] },
  { key: 'device', label: 'Nơi sử dụng chính', values: [value('phone', 'Trên điện thoại'), value('desktop', 'Trên máy tính')] },
  { key: 'scale', label: 'Quy mô', askedAtStep: 1, values: [value('small', 'Nhóm nhỏ, dùng thử'), value('single', 'Một tổ chức'), value('multi', 'Nhiều tổ chức, chi nhánh')] },
  { key: 'change', label: 'Sửa dữ liệu đã chốt', askedAtStep: 4, values: [value('free', 'Được sửa tự do'), value('approval', 'Sửa khi có người duyệt'), value('locked', 'Khóa, không sửa')] },
]);

/** Một tín hiệu khả dĩ gấp bao nhiêu lần nếu cách hiểu đó là đúng. */
export const LIKELIHOOD_RATIO = Object.freeze({ strong: 6, medium: 3, weak: 1.5 });
/** Xác suất câu trả lời trực tiếp phản ánh đúng ý khách; phần còn lại chia đều cho các cách hiểu khác. */
export const ANSWER_RELIABILITY = 0.85;
export const LIKELY_THRESHOLD = 0.8;
export const LEANING_THRESHOLD = 0.55;

export const NeedStatus = Object.freeze({
  CONFIRMED: 'CONFIRMED',
  LIKELY: 'LIKELY',
  LEANING: 'LEANING',
  UNKNOWN: 'UNKNOWN',
});

export const findDimension = (key) => NEED_DIMENSIONS.find((d) => d.key === key) || null;
export const isNeedValue = (dimensionKey, valueKey) =>
  Boolean(findDimension(dimensionKey)?.values.some((v) => v.key === valueKey));

/** Định lý Bayes: hậu nghiệm tỉ lệ với tiên nghiệm nhân khả năng xảy ra. */
export function bayesUpdate(prior, likelihood) {
  const joint = prior.map((p, i) => p * likelihood[i]);
  const total = joint.reduce((a, b) => a + b, 0);
  return total > 0 ? joint.map((x) => x / total) : [...prior];
}

/** Độ bất định Shannon, tính bằng bit. */
export function entropy(probabilities) {
  return probabilities.reduce((sum, p) => (p > 0 ? sum - p * Math.log2(p) : sum), 0);
}

/** P(khách trả lời phương án `answer` | từng cách hiểu). */
export function answerLikelihood(size, answer, reliability = ANSWER_RELIABILITY) {
  return Array.from({ length: size }, (_, i) => (i === answer ? reliability : (1 - reliability) / (size - 1)));
}

/** Lượng bất định kỳ vọng giảm được khi hỏi thẳng một khía cạnh (Expected Information Gain). */
export function expectedInformationGain(prior, reliability = ANSWER_RELIABILITY) {
  const remaining = prior.reduce((sum, _, answer) => {
    const likelihood = answerLikelihood(prior.length, answer, reliability);
    const pAnswer = prior.reduce((s, p, i) => s + p * likelihood[i], 0);
    return sum + pAnswer * entropy(bayesUpdate(prior, likelihood));
  }, 0);
  return entropy(prior) - remaining;
}

/** Các cặp mong muốn khó cùng đúng. `label` và `message` hiện cho khách và cho Requirement Judge. */
export const NEED_CONFLICTS = Object.freeze([
  { id: 'safety-free', label: 'Chặt chẽ hay sửa tự do', when: { priority: 'safety', change: 'free' }, message: 'Ưu tiên dữ liệu chặt chẽ nhưng lại cho sửa tự do dữ liệu đã chốt.' },
  { id: 'internal-service', label: 'Cách khách bên ngoài nhận tin', when: { audience: 'internal', motive: 'service' }, message: 'Muốn phục vụ người bên ngoài nhanh hơn nhưng hệ thống chỉ dành cho người trong tổ chức.' },
  { id: 'speed-multi', label: 'Có sớm hay phủ nhiều nơi', when: { priority: 'speed', scale: 'multi' }, message: 'Muốn có sớm, ít chi phí nhưng phạm vi lại gồm nhiều tổ chức, chi nhánh.' },
]);

/**
 * Tìm mâu thuẫn trong danh sách mong muốn đã ghi vào đặc tả (kết quả của NeedProfile.toSpec()).
 * Mâu thuẫn đã được khách làm rõ thì bỏ qua.
 */
export function findConflicts(needs, clarifications = []) {
  const held = new Map(needs.map((n) => [n.dimension, n.value]));
  return NEED_CONFLICTS.filter(
    (c) =>
      Object.entries(c.when).every(([dimension, wanted]) => held.get(dimension) === wanted) &&
      !clarifications.some((r) => r.topic === `conflict:${c.id}`)
  );
}

const sameText = (a, b) => a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

/**
 * Hồ sơ mong muốn của khách. Chỉ lưu bằng chứng; xác suất luôn được tính lại từ bằng chứng,
 * nên mọi dự đoán đều truy ngược được về lời khách.
 */
export class NeedProfile {
  constructor({ statements = [], evidence = [], requirements = [], asked = [], pending = null } = {}) {
    this.statements = statements; // string[]: các lời khách đã nói
    this.evidence = evidence; // { dimension, value, kind: 'signal'|'answer'|'confirm', strength?, quote }[]
    this.requirements = requirements; // { topic, label, text }[]: điều khách nói rõ, ghi thẳng vào đặc tả
    this.asked = asked; // { topic, strategy, question, selectedKey, selectedLabel, customText }[]
    this.pending = pending; // câu hỏi tư vấn đang chờ trả lời
  }

  addEvidence(item) {
    if (!isNeedValue(item.dimension, item.value)) return false;
    const duplicate = this.evidence.some(
      (e) => e.kind === item.kind && e.dimension === item.dimension && e.value === item.value && sameText(e.quote, item.quote)
    );
    if (duplicate && item.kind === 'signal') return false;
    this.evidence.push(item);
    return true;
  }

  addRequirement(item) {
    this.requirements = [...this.requirements.filter((r) => r.topic !== item.topic), item];
  }

  wasAsked(topic) {
    return this.asked.some((a) => a.topic === topic);
  }

  /** Phân phối xác suất trên các cách hiểu của một khía cạnh. Lời xác nhận của khách luôn thắng dự đoán. */
  distribution(dimensionKey) {
    const { values } = findDimension(dimensionKey);
    const items = this.evidence.filter((e) => e.dimension === dimensionKey);
    const confirmed = items.findLast((e) => e.kind === 'confirm');
    if (confirmed) return values.map((v) => (v.key === confirmed.value ? 1 : 0));
    return items.reduce(
      (prior, e) => {
        const index = values.findIndex((v) => v.key === e.value);
        const likelihood =
          e.kind === 'answer'
            ? answerLikelihood(values.length, index)
            : values.map((_, i) => (i === index ? LIKELIHOOD_RATIO[e.strength] || LIKELIHOOD_RATIO.weak : 1));
        return bayesUpdate(prior, likelihood);
      },
      values.map(() => 1 / values.length)
    );
  }

  probabilityOf(dimensionKey, valueKey) {
    const index = findDimension(dimensionKey).values.findIndex((v) => v.key === valueKey);
    return this.distribution(dimensionKey)[index] ?? 0;
  }

  /** Dự đoán hiện tại của một khía cạnh, kèm lời khách làm căn cứ. */
  predict(dimensionKey) {
    const dimension = findDimension(dimensionKey);
    const distribution = this.distribution(dimensionKey);
    const probability = Math.max(...distribution);
    const top = dimension.values[distribution.indexOf(probability)];
    const items = this.evidence.filter((e) => e.dimension === dimensionKey);
    let status = NeedStatus.UNKNOWN;
    if (items.some((e) => e.kind === 'confirm')) status = NeedStatus.CONFIRMED;
    else if (items.length && probability >= LIKELY_THRESHOLD) status = NeedStatus.LIKELY;
    else if (items.length && probability >= LEANING_THRESHOLD) status = NeedStatus.LEANING;
    return {
      dimension,
      value: status === NeedStatus.UNKNOWN ? null : top,
      probability,
      distribution,
      status,
      quotes: [...new Set(items.filter((e) => e.value === top.key && e.quote).map((e) => e.quote))],
    };
  }

  predictAll() {
    return NEED_DIMENSIONS.map((d) => this.predict(d.key));
  }

  /** Bản rút gọn để ghi vào đặc tả; tách rõ điều khách xác nhận với điều mới là dự đoán. */
  toSpec() {
    return this.predictAll()
      .filter((p) => p.value)
      .map((p) => ({
        dimension: p.dimension.key,
        label: p.dimension.label,
        value: p.value.key,
        text: p.value.label,
        confirmed: p.status === NeedStatus.CONFIRMED,
        quotes: p.quotes,
      }));
  }
}

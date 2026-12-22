import { lower, percent } from '../../application/needs/language.js';
import { coverageScore } from '../../application/needs/QuestionStrategies.js';
import { NeedStatus } from '../../domain/needs.js';
import { card, el, icon, toast } from '../dom.js';
import { QuestionForm } from './QuestionForm.js';

const STRATEGY_LABELS = Object.freeze({
  conflict: 'Hai ý cần cân nhắc',
  vague: 'Làm rõ từ mơ hồ',
  gain: 'Điểm còn phân vân nhất',
  coverage: 'Mục còn trống',
});
const STATUS_LABELS = Object.freeze({
  [NeedStatus.CONFIRMED]: 'Đã xác nhận',
  [NeedStatus.LIKELY]: 'Khá chắc',
  [NeedStatus.LEANING]: 'Đang nghiêng về',
  [NeedStatus.UNKNOWN]: 'Chưa rõ',
});

/** Thẻ câu hỏi tư vấn kế tiếp, kèm lý do hỏi. */
export function buildConsult(pending, { onAnswer, onSkip }) {
  const other = { key: 'D', letter: 'ABCD'[pending.options.length], label: 'Khác' };
  const form = new QuestionForm({ number: pending.number, question: pending.question, options: [...pending.options, other] });
  const submit = () => {
    const answer = form.value();
    if (!answer) {
      toast('Hãy chọn một phương án. Nếu chọn Khác, cần nhập nội dung.');
      return;
    }
    onAnswer(answer);
  };
  return card(
    'lam',
    'chat',
    'Câu hỏi tư vấn kế tiếp',
    el('p', { class: 'why' }, el('strong', {}, STRATEGY_LABELS[pending.strategy] || 'Vì sao hỏi'), pending.why),
    form.node,
    el('button', { type: 'button', id: 'consultBtn', class: 'btn btn-primary btn-wide', onclick: submit }, 'Trả lời'),
    el(
      'div',
      { class: 'consult-more' },
      el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => onAnswer({ selectedKey: 'UNSURE' }) }, 'Tôi chưa chắc'),
      el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => onSkip() }, 'Bỏ qua phần tư vấn')
    )
  );
}

function needRow(prediction, { onConfirm, readOnly }) {
  const { dimension, value, probability, status, quotes } = prediction;
  const confirmed = status === NeedStatus.CONFIRMED;
  const statusText = `${STATUS_LABELS[status]}${value && !confirmed ? `, ${percent(probability)}` : ''}`;
  const select = el(
    'select',
    { onchange: (e) => onConfirm({ dimension: dimension.key, value: e.target.value }) },
    !value && el('option', { value: '', selected: true, disabled: true }, 'Chưa rõ, bấm để chọn'),
    dimension.values.map((v) => el('option', { value: v.key, selected: v.key === value?.key }, v.label))
  );
  select.setAttribute('aria-label', `${dimension.label}: chọn để sửa dự đoán`);
  return el(
    'li',
    { class: `need need-${lower(status)}` },
    el('div', { class: 'need-head' }, el('strong', {}, dimension.label), el('span', { class: 'need-status' }, statusText)),
    readOnly
      ? el('p', {}, value?.label || 'Chưa rõ')
      : el(
          'div',
          { class: 'need-edit' },
          select,
          value && !confirmed && el('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Xác nhận ${dimension.label}: ${value.label}`, onclick: () => onConfirm({ dimension: dimension.key, value: value.key }) }, 'Đúng')
        ),
    value && !confirmed && quotes.length > 0 && el('p', { class: 'need-quote' }, `Căn cứ: ${quotes.slice(0, 2).map((q) => `“${q}”`).join(', ')}`)
  );
}

/** Bảng dự đoán mong muốn. Khách thấy căn cứ của từng dự đoán và sửa được ngay. */
export function buildNeeds(session, { onConfirm, onStatement, readOnly = false }) {
  const profile = session.needs;
  const input = el('input', { type: 'text', class: 'custom-input', placeholder: 'Ví dụ: phụ huynh hay gọi hỏi điểm' });
  input.setAttribute('aria-label', 'Khách nói thêm');
  const add = (event) => {
    event.preventDefault();
    if (input.value.trim()) onStatement(input.value);
    else input.focus();
  };
  const panel = card(
    'suong',
    'target',
    'Dự đoán mong muốn của khách',
    el('p', { class: 'need-note' }, `Đoán từ lời khách, chưa phải kết luận. Sai chỗ nào, sửa ngay chỗ đó. Độ đầy đủ: ${Math.round(coverageScore(profile) * 100)}%.`),
    el('ul', { class: 'needs' }, profile.predictAll().map((p) => needRow(p, { onConfirm, readOnly }))),
    profile.requirements.length > 0 &&
      el('div', { class: 'need-said' }, el('h3', {}, 'Khách đã nói rõ'), el('ul', {}, profile.requirements.map((r) => el('li', {}, icon('check'), el('span', {}, el('strong', {}, `${r.label}: `), r.text))))),
    !readOnly && el('form', { class: 'need-add', onsubmit: add }, input, el('button', { type: 'submit', class: 'btn btn-outline' }, 'Ghi thêm lời khách'))
  );
  panel.classList.add('needs-wide');
  return panel;
}

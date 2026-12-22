import { el, icon } from '../dom.js';

const DEFAULT_OTHER = 'Khác';

/** Một câu hỏi A/B/C/D, có ô nhập riêng khi chọn D. `letter` thay chữ cái hiển thị nếu câu ít phương án hơn. */
export class QuestionForm {
  constructor({ number = null, question, options, example = '' }) {
    this.selectedKey = null;
    this.options = options;
    this.customInput = el('input', { type: 'text', class: 'custom-input hidden', placeholder: 'Nhập phương án của bạn' });
    this.customInput.setAttribute('aria-label', `Phương án khác cho câu: ${question}`);
    this.exampleText = el('span', {}, example);
    this.exampleRow = el('p', { class: 'example' }, icon('bulb'), el('span', {}, el('strong', {}, 'Ví dụ: '), this.exampleText));
    this.exampleRow.classList.toggle('hidden', !example);
    this.defaultExample = example;

    const longest = Math.max(...options.map((o) => o.label.length));
    this.buttons = options.map((opt) =>
      el(
        'button',
        { type: 'button', class: 'option', 'aria-pressed': 'false', onclick: () => this.select(opt.key) },
        `${opt.letter || opt.key}. ${opt.key === 'D' ? DEFAULT_OTHER : opt.label}`
      )
    );
    this.node = el(
      'fieldset',
      { class: 'question' },
      el('legend', {}, number && el('span', { class: 'q-number' }, String(number)), el('span', {}, question)),
      el('div', { class: `options ${longest > 34 ? 'options-long' : ''}` }, this.buttons),
      this.customInput,
      this.exampleRow
    );
  }

  select(key) {
    this.selectedKey = key;
    this.options.forEach((opt, i) => this.buttons[i].setAttribute('aria-pressed', String(opt.key === key)));
    this.customInput.classList.toggle('hidden', key !== 'D');
    if (key === 'D') this.customInput.focus();
    const chosen = this.options.find((o) => o.key === key);
    const example = (key !== 'D' && chosen?.example) || this.defaultExample;
    this.exampleText.textContent = example;
    this.exampleRow.classList.toggle('hidden', !example);
  }

  /** @returns {{ selectedKey: string, customText: string } | null} null nếu chưa trả lời đủ. */
  value() {
    const customText = this.customInput.value.trim();
    if (!this.selectedKey || (this.selectedKey === 'D' && !customText)) return null;
    return { selectedKey: this.selectedKey, customText: this.selectedKey === 'D' ? customText : '' };
  }
}

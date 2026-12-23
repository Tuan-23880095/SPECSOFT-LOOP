import { percent } from '../../application/needs/language.js';
import { RiskLevel, UserAnswer } from '../../domain/entities.js';
import { traceMatrix } from '../../domain/verification.js';
import { card, el, icon, toast } from '../dom.js';
import { CONFIDENCE_LABELS, STEP_GUIDES } from '../stepGuides.js';
import { buildConsult, buildNeeds } from './NeedPanel.js';
import { QuestionForm } from './QuestionForm.js';

const SAMPLE_IDEA = 'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.';

const paragraph = (text, cls = '') => el('p', { class: cls }, text);
const tagList = (topics) => el('ul', { class: 'tags' }, topics.map((t) => el('li', {}, icon('tag'), t)));

/**
 * Màn hình làm việc ba cột của từng bước:
 * trái là bối cảnh, giữa là phân tích/đối sánh, phải là câu hỏi cần xác nhận.
 */
export class WorkspaceView {
  /**
   * @param {object} deps
   * @param {{ stepNumber: number, stepTitle: string }[]} deps.steps
   * @param {(idea: string) => void} deps.onAnalyze
   * @param {(answer: UserAnswer) => void} deps.onSubmit
   * @param {() => void} deps.onNew
   * @param {{ onAnswer: Function, onSkip: Function, onConfirm: Function, onStatement: Function }} deps.needs
   *   Thao tác trên phần dự đoán mong muốn; tham số cuối luôn là nội dung đang sửa dở.
   */
  constructor({ steps, onAnalyze, onSubmit, onNew, needs }) {
    this.steps = steps;
    this.onAnalyze = onAnalyze;
    this.onSubmit = onSubmit;
    this.onNew = onNew;
    this.needs = needs;
    this.root = document.getElementById('workspace');
  }

  /**
   * @param {import('../../domain/entities.js').SpecSession | null} session
   * @param {import('../../domain/entities.js').StepPrompt | null} prompt
   * @param {HTMLElement} judgePanel
   */
  render(session, prompt, judgePanel) {
    const step = session ? session.currentStep : 1;
    const finalized = session?.status === 'FINALIZED';
    this._renderStepper(step, finalized);
    this._renderHead(step, finalized);
    this._renderSummary(session, step, finalized);

    this.root.className = `workspace ${step === 1 ? 'workspace-first' : 'workspace-step'}`;
    if (step === 1) {
      const pending = session?.needs.pending;
      this.root.replaceChildren(
        this._ideaInput(session),
        this._understanding(session),
        pending ? buildConsult(pending, this._needHandlers()) : this._firstQuestions(session, prompt),
        ...(session ? [buildNeeds(session, this._needHandlers())] : [])
      );
      return;
    }
    const middle =
      step === 7 ? judgePanel : step === 8 ? this._readiness(session) : this._comparison(prompt);
    this.root.replaceChildren(
      this._context(session),
      middle,
      finalized ? this._finished() : this._decision(prompt),
      buildNeeds(session, { ...this._needHandlers(), readOnly: finalized })
    );
  }

  /** Gắn phần hiểu ý tưởng đang sửa dở vào mọi thao tác, vì màn hình sẽ được dựng lại sau đó. */
  _needHandlers() {
    const draft = () => ({ understanding: this.root.contains(this.understandingInput) ? this.understandingInput.value : '' });
    return Object.fromEntries(Object.entries(this.needs).map(([name, fn]) => [name, (...args) => fn(...args, draft())]));
  }

  _renderStepper(current, finalized) {
    document.getElementById('stepper').replaceChildren(
      ...this.steps.map(({ stepNumber, stepTitle }) => {
        const done = finalized || stepNumber < current;
        const active = !finalized && stepNumber === current;
        return el(
          'span',
          { class: `step ${done ? 'done' : ''} ${active ? 'active' : ''}`, 'aria-current': active ? 'step' : null },
          el('span', { class: 'step-dot' }, done ? icon('check') : String(stepNumber)),
          stepTitle
        );
      })
    );
    const active = document.querySelector('.step.active');
    if (active) {
      const bar = document.getElementById('stepper');
      bar.scrollLeft = active.offsetLeft - bar.offsetLeft - 16;
    }
  }

  _renderHead(step, finalized) {
    const guide = STEP_GUIDES[step];
    const title = finalized ? 'Bản đặc tả đã hoàn tất' : `${step}. ${this.steps[step - 1].stepTitle}`;
    const subtitle = finalized ? 'Xem lại bên dưới, tải về hoặc in để bàn giao.' : guide.subtitle;
    document
      .getElementById('pageHead')
      .replaceChildren(
        el('span', { class: 'head-icon tone-suong' }, icon(guide.icon)),
        el('div', {}, el('h1', {}, title), paragraph(subtitle))
      );
  }

  _renderSummary(session, step, finalized) {
    const labels =
      step === 1
        ? ['Ý tưởng', 'Làm rõ', 'Xác nhận', 'Sang bước tiếp theo']
        : ['Nhập ý tưởng', this.steps[step - 1].stepTitle, 'Xác nhận', step === 8 ? 'Bàn giao' : 'Sang bước tiếp theo'];
    // Mốc đang chờ: chưa có ý tưởng thì ở mốc 1, đang trả lời câu hỏi thì ở mốc 3.
    const current = finalized ? 5 : session ? 3 : 1;
    document.getElementById('summaryBar').replaceChildren(
      el('h2', { class: 'summary-title' }, el('span', { class: 'title-icon' }, icon('doc')), session ? `Tóm tắt vòng ${step}` : 'Vòng 1'),
      el(
        'ol',
        { class: 'milestones' },
        labels.map((label, i) => {
          const n = i + 1;
          const state = n < current ? 'done' : n === current ? 'active' : '';
          return el('li', { class: state }, el('span', { class: 'dot' }, n < current ? icon('check') : String(n)), el('span', {}, label));
        })
      ),
      el('p', { class: 'tip' }, el('span', { class: 'tip-icon' }, icon('star')), el('span', {}, el('strong', {}, 'Gợi ý: '), STEP_GUIDES[step].hint))
    );
  }

  _ideaInput(session) {
    const input = el('textarea', {
      id: 'ideaInput',
      rows: 6,
      placeholder: 'Ví dụ: Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.',
      value: session?.rawIdea || '',
    });
    input.setAttribute('aria-label', 'Ý tưởng ban đầu');
    const analyze = () => {
      const idea = input.value.trim();
      if (!idea) {
        toast('Hãy nhập ý tưởng phần mềm trước.');
        input.focus();
        return;
      }
      this.onAnalyze(idea);
    };
    return card(
      'suong',
      'bulb',
      'Ý tưởng ban đầu',
      input,
      session?.analysis?.topics.length
        ? tagList(session.analysis.topics)
        : el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => { input.value = SAMPLE_IDEA; input.focus(); } }, 'Dùng ví dụ mẫu'),
      el('button', { type: 'button', id: 'startBtn', class: 'btn btn-primary btn-wide', onclick: analyze }, icon('search'), session ? 'Phân tích lại ý tưởng' : 'Phân tích ý tưởng'),
      el('p', { class: 'hint' }, 'Dự án được lưu trên trình duyệt này và trên máy chủ, chủ trang có thể xem lại. Đừng nhập thông tin mật.')
    );
  }

  _understanding(session) {
    if (!session) {
      return card('luc', 'chat', 'Cách hệ thống đang hiểu ý tưởng', paragraph('Sau khi phân tích, hệ thống sẽ nói lại ý tưởng theo cách nó hiểu, kèm các vấn đề chính cần giải quyết.', 'empty'));
    }
    const { analysis, document: doc } = session;
    this.understandingInput = el('textarea', { id: 'understandingInput', rows: 6, value: doc.understanding });
    this.understandingInput.setAttribute('aria-label', 'Cách hệ thống đang hiểu ý tưởng, có thể sửa');
    return card(
      'luc',
      'chat',
      'Cách hệ thống đang hiểu ý tưởng',
      this.understandingInput,
      doc.keyProblems.length > 0 &&
        el(
          'div',
          { class: 'problems' },
          el('h3', {}, icon('target'), 'Vấn đề chính'),
          el('ul', {}, doc.keyProblems.map((p) => el('li', {}, p)))
        ),
      analysis &&
        el('p', { class: 'confidence' }, icon('shield'), el('span', {}, 'Mức chắc chắn: ', el('strong', {}, CONFIDENCE_LABELS[analysis.confidence])))
    );
  }

  _firstQuestions(session, prompt) {
    if (!session || !prompt) {
      return card('lam', 'help', 'Câu hỏi cần xác nhận', paragraph('Hệ thống sẽ hỏi vài câu chọn theo đúng lời bạn vừa nói, rồi đến ba câu chốt phạm vi, mục đích và cách xử lý khi thiếu thông tin.', 'empty'));
    }
    const main = new QuestionForm({
      number: 1,
      question: prompt.question,
      options: prompt.options,
      example: prompt.options.find((o) => o.example)?.example || '',
    });
    const extras = prompt.extraQuestions.map((q, i) => ({ id: q.id, form: new QuestionForm({ ...q, number: i + 2 }) }));
    const submit = () => {
      const answer = main.value();
      const extraAnswers = Object.fromEntries(extras.map(({ id, form }) => [id, form.value()]));
      if (!answer || Object.values(extraAnswers).some((v) => !v)) {
        toast('Hãy trả lời đủ ba câu hỏi. Nếu chọn D, cần nhập nội dung.');
        return;
      }
      this.onSubmit(new UserAnswer({ ...answer, understanding: this.understandingInput.value, extraAnswers }));
    };
    return card(
      'lam',
      'help',
      'Câu hỏi cần xác nhận',
      prompt.recommendation?.personalized &&
        el('p', { class: 'why' }, el('strong', {}, `Câu 1 nên chọn ${prompt.recommendation.key}`), prompt.recommendation.reason),
      main.node,
      extras.map(({ form }) => form.node),
      el('button', { type: 'button', id: 'submitAnswerBtn', class: 'btn btn-primary btn-wide', onclick: submit }, 'Xác nhận và sang bước 2')
    );
  }

  _context(session) {
    const steps = this.steps.filter((s) => session.decisions.some((d) => d.stepNumber === s.stepNumber));
    return el(
      'div',
      { class: 'column' },
      card('suong', 'bulb', 'Ý tưởng ban đầu', paragraph(session.rawIdea, 'idea-quote'), session.analysis?.topics.length > 0 && tagList(session.analysis.topics)),
      card(
        'suong',
        'layers',
        'Đã chốt',
        el(
          'ul',
          { class: 'decided' },
          steps.map((s) => {
            const decision = session.decisions.find((d) => d.stepNumber === s.stepNumber);
            return el('li', {}, icon('check'), el('span', {}, el('strong', {}, s.stepTitle), decision.selectedLabel));
          })
        )
      )
    );
  }

  _comparison(prompt) {
    const rows = prompt.options.filter((o) => o.key !== 'D');
    const cell = (label, text) => el('td', { 'data-label': label }, text || 'Chưa có đánh giá');
    return card(
      'luc',
      'table',
      'Bảng đối sánh phương án',
      el(
        'table',
        { class: 'compare' },
        el('thead', {}, el('tr', {}, ['Phương án', 'Phù hợp khi', 'Điểm mạnh', 'Cần lưu ý'].map((h) => el('th', { scope: 'col' }, h)))),
        el(
          'tbody',
          {},
          rows.map((o) =>
            el(
              'tr',
              { class: prompt.recommendation?.key === o.key ? 'recommended' : '' },
              el('th', { scope: 'row' }, el('span', { class: 'opt-key' }, o.key), el('span', {}, o.label), o.match !== undefined && el('span', { class: 'match' }, `Khớp mong muốn: ${percent(o.match)}`)),
              cell('Phù hợp khi', o.fit || o.example),
              cell('Điểm mạnh', o.pros),
              cell('Cần lưu ý', o.cons)
            )
          )
        )
      )
    );
  }

  _decision(prompt) {
    const form = new QuestionForm({ question: prompt.question, options: prompt.options });
    const submit = () => {
      const answer = form.value();
      if (!answer) {
        toast('Hãy chọn một phương án. Nếu chọn D, cần nhập nội dung.');
        return;
      }
      this.onSubmit(new UserAnswer(answer));
    };
    const { recommendation } = prompt;
    const last = prompt.stepNumber === 8;
    return el(
      'div',
      { class: 'column' },
      card(
        'lam',
        'bulb',
        recommendation ? `${recommendation.personalized ? 'Đề xuất cho khách này' : 'Đề xuất'}: phương án ${recommendation.key}` : 'Vì sao cần bước này',
        paragraph(recommendation?.reason || prompt.explanation, 'proposal')
      ),
      card(
        'lam',
        'help',
        'Câu hỏi cần xác nhận',
        form.node,
        el('button', { type: 'button', id: 'submitAnswerBtn', class: 'btn btn-primary btn-wide', onclick: submit }, last ? 'Xuất bản đặc tả' : `Xác nhận và sang bước ${prompt.stepNumber + 1}`)
      )
    );
  }

  _readiness(session) {
    const doc = session.document;
    const open = session.judgeIssues.filter((i) => i.status === 'OPEN').length;
    const untested = traceMatrix(doc).filter((r) => !r.tests.length).length;
    const counted = (n, unit) => (n ? `${n} ${unit}` : '');
    const rows = [
      ['Phạm vi', doc.scope],
      ['Tác nhân', counted(doc.actors.length, 'vai trò')],
      ['Chức năng', counted(doc.features.length, 'chức năng')],
      ['Quy tắc nghiệp vụ', counted(doc.businessRules.length, 'quy tắc')],
      ['Kiến trúc', doc.architectureChoice && `${doc.architectureChoice}, ${doc.architecture.components.length} thành phần, ${doc.architecture.entities.length} bảng dữ liệu`],
      ['Use Case', counted(doc.useCases.length, 'use case')],
      ['Yêu cầu phi chức năng', counted(doc.nonFunctionalRequirements.length, 'yêu cầu')],
      ['Đánh giá rủi ro', doc.risks.length ? `${doc.risks.length} rủi ro, ${doc.risks.filter((r) => r.level === RiskLevel.HIGH).length} ở mức cao` : ''],
      ['Test case', doc.testCases.length && !untested ? `${doc.testCases.length} test case, phủ đủ yêu cầu` : '', doc.testCases.length ? `Còn ${untested} yêu cầu chưa có test` : 'Còn thiếu'],
      ['5 AI Judge', session.judgeRounds && !open ? `Đã chạy ${session.judgeRounds} vòng, không còn vấn đề mở` : '', session.judgeRounds ? `Còn ${open} vấn đề mở` : 'Chưa chạy'],
    ];
    return card(
      'luc',
      'table',
      'Kiểm tra trước khi bàn giao',
      el(
        'ul',
        { class: 'readiness' },
        rows.map(([label, value, missing = 'Còn thiếu']) =>
          el('li', { class: value ? 'ok' : 'missing' }, el('span', { class: 'dot' }, value ? icon('check') : '!'), el('strong', {}, label), el('span', {}, value || missing))
        )
      )
    );
  }

  _finished() {
    return card(
      'lam',
      'check',
      'Sẵn sàng bàn giao',
      paragraph('Bản đặc tả đã được xuất bản. Bạn vẫn có thể xem lại từng phiên bản trong Lịch sử phiên bản.', 'proposal'),
      el('a', { class: 'btn btn-quiet btn-wide', href: '#lich-su' }, 'Xem lịch sử phiên bản'),
      el('button', { type: 'button', class: 'btn btn-primary btn-wide', onclick: this.onNew }, 'Bắt đầu dự án mới')
    );
  }
}

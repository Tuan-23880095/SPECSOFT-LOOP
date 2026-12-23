import { numbered, traceMatrix } from '../../domain/verification.js';
import { el } from '../dom.js';
import { SEVERITY_LABELS } from '../stepGuides.js';

const TABS = ['formatted', 'markdown', 'trace'];

function textOr(value) {
  return value ? el('p', {}, value) : el('p', { class: 'empty' }, 'Chưa xác định');
}
function listOr(items) {
  return items.length ? el('ul', {}, items.map((x) => el('li', {}, x))) : textOr('');
}
function section(title, ...children) {
  return el('section', {}, el('h3', {}, title), children);
}

/** Bảng cuộn ngang được trên điện thoại. Mỗi hàng là danh sách ô: chuỗi hoặc phần tử. */
function dataTable(headers, rows) {
  return el(
    'div',
    { class: 'table-scroll', tabIndex: 0, role: 'region', 'aria-label': `Bảng ${headers.join(', ')}` },
    el(
      'table',
      { class: 'spec-table' },
      el('thead', {}, el('tr', {}, headers.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, c || '')))))
    )
  );
}

const wide = (title, ...children) => el('section', { class: 'spec-wide' }, el('h3', {}, title), children);
const level = (value) => el('span', { class: `level level-${value.toLowerCase()}` }, SEVERITY_LABELS[value]);
const labelled = (label, items) => items.length > 0 && el('div', {}, el('strong', {}, label), el('ul', {}, items.map((x) => el('li', {}, x))));

function ruleItem(r) {
  return el(
    'li',
    {},
    el('strong', {}, `${r.id}, ${r.title}: `),
    r.statement,
    r.exception && el('span', { class: 'note' }, `Ngoại lệ: ${r.exception}`),
    r.violation && el('span', { class: 'note' }, `Khi vi phạm: ${r.violation}`)
  );
}

function useCaseItem(u) {
  return el(
    'details',
    { class: 'spec-item' },
    el('summary', {}, `${u.id}, ${u.name} (${u.actor})`),
    labelled('Điều kiện trước', u.preconditions),
    el('p', {}, el('strong', {}, 'Luồng chính: '), u.mainFlow),
    labelled('Luồng ngoại lệ', u.exceptionFlows),
    labelled('Kết quả sau khi xong', u.postconditions),
    labelled('Tiêu chí chấp nhận', u.acceptanceCriteria),
    u.ruleIds.length > 0 && el('p', {}, el('strong', {}, 'Quy tắc áp dụng: '), u.ruleIds.join(', '))
  );
}

function testItem(t) {
  return el(
    'details',
    { class: 'spec-item' },
    el('summary', {}, `${t.id}, ${t.title}`, el('span', { class: 'note' }, `${t.type}. Kiểm ${t.refs.join(', ') || 'toàn hệ thống'}`)),
    t.derived && el('p', { class: 'note' }, 'Khung do hệ thống tự thêm để không sót yêu cầu, cần điền dữ liệu cụ thể trước khi chạy.'),
    t.precondition && el('p', {}, el('strong', {}, 'Điều kiện trước: '), t.precondition),
    t.data && el('p', {}, el('strong', {}, 'Dữ liệu thử: '), t.data),
    el('ol', {}, t.steps.map((s) => el('li', {}, s))),
    el('p', {}, el('strong', {}, 'Kết quả mong đợi: '), t.expected)
  );
}

function architectureSection(doc) {
  const { components, entities, dataFlow, deployment, alternatives } = doc.architecture;
  return wide(
    'Kiến trúc và lưu trữ',
    textOr(doc.architectureChoice),
    doc.architectureRationale && el('p', {}, doc.architectureRationale),
    doc.dataStorageChoice && el('p', {}, `Lưu trữ: ${doc.dataStorageChoice}`),
    components.length > 0 && [el('h4', {}, 'Thành phần và trách nhiệm'), dataTable(['Thành phần', 'Trách nhiệm', 'Phụ thuộc vào'], components.map((c) => [c.name, c.responsibility, c.dependsOn.join(', ') || 'Không']))],
    entities.length > 0 && [el('h4', {}, 'Mô hình dữ liệu'), dataTable(['Bảng', 'Cột chính', 'Quan hệ và ràng buộc'], entities.map((e) => [e.name, e.fields.join(', '), e.relations.join('; ')]))],
    dataFlow.length > 0 && [el('h4', {}, 'Đường đi của một thao tác'), el('ol', {}, dataFlow.map((s) => el('li', {}, s)))],
    deployment.length > 0 && [el('h4', {}, 'Triển khai và vận hành'), listOr(deployment)],
    alternatives.length > 0 && [el('h4', {}, 'Phương án không chọn'), listOr(alternatives.map((a) => `${a.option}: ${a.reason}`))]
  );
}

/** Dựng nội dung bản đặc tả để đọc; dùng cho cả bản hiện tại và phiên bản cũ. */
export function buildSpec(session) {
  const doc = session.document;
  return [
    el('h2', { class: 'spec-title' }, doc.projectTitle),
    el('p', { class: 'spec-idea' }, `Ý tưởng gốc: ${session.rawIdea}`),
    el(
      'div',
      { class: 'spec-grid' },
      section('Cách hiểu đã xác nhận', textOr(doc.understanding), doc.specPurpose && el('p', {}, `Mục đích: ${doc.specPurpose}`), doc.missingInfoPolicy && el('p', {}, `Khi thiếu thông tin: ${doc.missingInfoPolicy}`)),
      (doc.customerNeeds.length > 0 || doc.clarifications.length > 0) &&
        section(
          'Mong muốn của khách',
          listOr([
            ...doc.customerNeeds.filter((n) => n.confirmed).map((n) => `${n.label}: ${n.text} (khách đã xác nhận)`),
            ...doc.clarifications.map((c) => `${c.label}: ${c.text} (khách đã nói rõ)`),
            ...doc.customerNeeds.filter((n) => !n.confirmed).map((n) => `${n.label}: ${n.text} (dự đoán, cần xác nhận)`),
          ])
        ),
      section('Phạm vi', textOr(doc.scope)),
      section('Tác nhân', listOr(doc.actors)),
      section('Chức năng cốt lõi', listOr(doc.features)),
      section('API', listOr(doc.apiEndpoints)),
      section('Màn hình chính', listOr(doc.uiScreens)),
      section('Yêu cầu phi chức năng', listOr(doc.nonFunctionalRequirements.map((n, i) => `${numbered('NFR', i)}. ${n}`)))
    ),
    wide('Quy tắc nghiệp vụ', doc.businessRules.length ? el('ul', {}, doc.businessRules.map(ruleItem)) : textOr('')),
    architectureSection(doc),
    wide('Use Case', doc.useCases.length ? doc.useCases.map(useCaseItem) : textOr('')),
    wide(
      'Đánh giá rủi ro',
      doc.risks.length
        ? dataTable(
            ['Mã', 'Rủi ro', 'Mức (khả năng × ảnh hưởng)', 'Cách giảm', 'Khi đã xảy ra', 'Người theo dõi'],
            doc.risks.map((r) => [r.id, `${r.title}${r.category ? ` (${r.category})` : ''}`, el('span', {}, level(r.level), el('span', { class: 'note' }, `${r.probability} × ${r.impact} = ${r.score}`)), r.mitigation, r.contingency, r.owner])
          )
        : textOr('')
    ),
    wide(
      'Test case',
      doc.testCases.length
        ? [
            doc.testCases.map(testItem),
            el('h4', {}, 'Ma trận truy vết yêu cầu'),
            dataTable(['Mã', 'Yêu cầu', 'Test case'], traceMatrix(doc).map((r) => [r.id, r.name, r.tests.join(', ') || 'Chưa có'])),
          ]
        : textOr('')
    ),
  ];
}

/** Danh sách các quyết định đã chọn ở từng bước. */
export function buildTrace(session) {
  if (!session.decisions.length) return [el('p', { class: 'empty' }, 'Chưa có quyết định nào.')];
  return [
    el(
      'ol',
      { class: 'trace' },
      session.decisions.map((d) =>
        el('li', {}, el('span', { class: 'trace-step' }, `Bước ${d.stepNumber}`), el('span', {}, d.question, el('strong', {}, `${d.selectedKey}. ${d.selectedLabel}`)))
      )
    ),
  ];
}

export class SpecView {
  constructor({ exporter }) {
    this.exporter = exporter;
    // Mục đang gập sẽ không được in, nên mở hết trước khi in.
    window.addEventListener('beforeprint', () => {
      for (const item of document.querySelectorAll('.spec-item')) item.open = true;
    });
    for (const btn of document.querySelectorAll('.tab')) {
      btn.addEventListener('click', () => this.show(btn.dataset.tab));
    }
  }

  show(name) {
    for (const btn of document.querySelectorAll('.tab')) {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === name));
    }
    for (const tab of TABS) document.getElementById(`tab-${tab}`).classList.toggle('hidden', tab !== name);
  }

  render(session) {
    this.markdown = this.exporter.export(session);
    document.getElementById('tab-formatted').replaceChildren(...buildSpec(session));
    document.getElementById('tab-markdown').textContent = this.markdown;
    document.getElementById('tab-trace').replaceChildren(...buildTrace(session));
  }
}

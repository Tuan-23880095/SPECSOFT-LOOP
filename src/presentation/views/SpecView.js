import { el } from '../dom.js';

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
      section('Quy tắc nghiệp vụ', listOr(doc.businessRules.map((r) => `${r.id}, ${r.title}: ${r.statement}`))),
      section('Kiến trúc và lưu trữ', textOr(doc.architectureChoice), doc.dataStorageChoice && el('p', {}, `Lưu trữ: ${doc.dataStorageChoice}`)),
      section('Use Case', listOr(doc.useCases.map((u) => `${u.id}, ${u.name} (${u.actor}): ${u.mainFlow}`))),
      section('API', listOr(doc.apiEndpoints)),
      section('Màn hình chính', listOr(doc.uiScreens)),
      section('Yêu cầu phi chức năng', listOr(doc.nonFunctionalRequirements))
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

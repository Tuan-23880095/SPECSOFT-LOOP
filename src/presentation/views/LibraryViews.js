import { el, formatTime, icon } from '../dom.js';
import { buildSpec } from './SpecView.js';

const head = (iconName, title, subtitle) =>
  el('header', { class: 'page-head' }, el('span', { class: 'head-icon tone-suong' }, icon(iconName)), el('div', {}, el('h1', {}, title), el('p', {}, subtitle)));

const emptyState = (message) => el('div', { class: 'card empty-state' }, el('p', {}, message), el('a', { class: 'btn btn-primary', href: '#trang-chu' }, 'Về Trang chủ'));

/** Danh sách dự án đã lưu trong trình duyệt. */
export function renderProjects(sessions, currentId, { onOpen, onNew }) {
  document.getElementById('view-du-an').replaceChildren(
    el('div', { class: 'head-row' }, head('folder', 'Dự án', 'Các bản đặc tả đã lưu trong trình duyệt này.'), el('button', { type: 'button', class: 'btn btn-primary', onclick: onNew }, 'Dự án mới')),
    sessions.length
      ? el(
          'ul',
          { class: 'project-list' },
          sessions.map((s) => {
            const done = s.status === 'FINALIZED';
            const completed = done ? 8 : s.currentStep - 1;
            return el(
              'li',
              { class: `card ${s.id === currentId ? 'current' : ''}` },
              el('div', { class: 'project-main' }, el('h2', {}, s.decisions.length ? s.document.projectTitle : 'Chưa đặt tên'), el('p', {}, s.rawIdea)),
              el('div', { class: 'project-progress' }, el('span', { class: 'bar' }, el('span', { style: `width:${(completed / 8) * 100}%` })), el('span', {}, done ? 'Đã hoàn tất' : `Đang ở bước ${s.currentStep} trên 8`)),
              el('p', { class: 'project-time' }, `Cập nhật ${formatTime(s.updatedAt)}`),
              el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => onOpen(s.id) }, done ? 'Xem' : 'Làm tiếp')
            );
          })
        )
      : emptyState('Chưa có dự án nào. Hãy nhập ý tưởng đầu tiên ở Trang chủ.')
  );
}

/** Dòng thời gian phiên bản của dự án đang mở; `selected` là số phiên bản đang xem. */
export function renderVersions(session, selected, { onSelect }) {
  const root = document.getElementById('view-lich-su');
  const title = head('history', 'Lịch sử phiên bản', session ? session.document.projectTitle : 'Mỗi lần bản đặc tả thay đổi, hệ thống lưu lại một phiên bản.');
  if (!session?.versions.length) {
    root.replaceChildren(title, emptyState(session ? 'Dự án này chưa có phiên bản nào. Phiên bản đầu tiên được lưu khi bạn xác nhận bước 1.' : 'Chưa mở dự án nào.'));
    return;
  }
  const number = selected || session.versions.length;
  root.replaceChildren(
    title,
    el(
      'div',
      { class: 'versions' },
      el(
        'ol',
        { class: 'version-list' },
        [...session.versions].reverse().map((v) =>
          el(
            'li',
            {},
            el('button', { type: 'button', 'aria-pressed': String(v.number === number), onclick: () => onSelect(v.number) }, el('strong', {}, `Phiên bản ${v.number}`), el('span', {}, v.label), el('small', {}, formatTime(v.createdAt)))
          )
        )
      ),
      el('article', { class: 'card spec-body' }, buildSpec(session.atVersion(number)))
    )
  );
}

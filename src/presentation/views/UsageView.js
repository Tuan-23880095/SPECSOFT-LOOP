import { SpecSession } from '../../domain/entities.js';
import { el, formatTime, icon } from '../dom.js';
import { buildSpec, buildTrace } from './SpecView.js';

/** Lịch sử dùng ứng dụng của mọi người. Mã chủ trang chỉ nằm trong bộ nhớ của trang, tải lại là phải nhập lại. */
export class UsageView {
  /** @param {{ root: HTMLElement, archive: { list: Function, open: Function } }} deps */
  constructor({ root, archive }) {
    this.root = root;
    this.archive = archive;
    this.code = '';
  }

  render() {
    if (this.code) return this._showList();
    this._showForm();
    return Promise.resolve();
  }

  _head(subtitle, ...actions) {
    return el(
      'div',
      { class: 'head-row' },
      el('header', { class: 'page-head' }, el('span', { class: 'head-icon tone-suong' }, icon('history')), el('div', {}, el('h1', {}, 'Lịch sử dùng ứng dụng'), el('p', {}, subtitle))),
      actions
    );
  }

  _showForm(error = '') {
    const input = el('input', { id: 'ownerCodeInput', class: 'custom-input', type: 'password', autocomplete: 'off', required: true });
    this.root.replaceChildren(
      this._head('Các dự án mọi người đã làm trên trang này. Chỉ chủ trang xem được.'),
      el(
        'form',
        {
          class: 'card owner-form',
          onsubmit: (e) => {
            e.preventDefault();
            this.code = input.value.trim();
            this._showList();
          },
        },
        el('label', { for: 'ownerCodeInput' }, 'Mã chủ trang'),
        input,
        el('p', { class: 'hint', role: 'alert' }, error),
        el('button', { type: 'submit', class: 'btn btn-primary' }, 'Xem lịch sử')
      )
    );
  }

  async _showList() {
    this.root.replaceChildren(this._head('Đang tải...'));
    let projects;
    try {
      projects = await this.archive.list(this.code);
    } catch (error) {
      this.code = '';
      this._showForm(error.message);
      return;
    }
    const lock = el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => { this.code = ''; this._showForm(); } }, 'Khóa lại');
    this.root.replaceChildren(
      this._head(projects.length ? `${projects.length} dự án, mới cập nhật đứng trước.` : 'Chưa có dự án nào được lưu.', lock),
      el('ul', { class: 'project-list' }, projects.map((p) => this._row(p)))
    );
  }

  _row(p) {
    const done = p.status === 'FINALIZED';
    return el(
      'li',
      { class: 'card' },
      el('div', { class: 'project-main' }, el('h2', {}, p.title || 'Chưa đặt tên'), el('p', {}, p.rawIdea)),
      el('div', {}, done ? 'Đã hoàn tất' : `Đang ở bước ${p.currentStep} trên 8`),
      el('p', { class: 'project-time' }, `Bắt đầu ${formatTime(p.createdAt)}`, el('br'), `Cập nhật ${formatTime(p.updatedAt)}`),
      el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this._open(p) }, 'Xem')
    );
  }

  async _open(p) {
    const back = el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this._showList() }, 'Về danh sách');
    let content;
    try {
      const session = new SpecSession(await this.archive.open(p.id, this.code));
      content = [
        el('article', { class: 'card spec-body' }, buildSpec(session)),
        el('article', { class: 'card spec-body' }, el('h3', {}, 'Nhật ký quyết định'), buildTrace(session)),
      ];
    } catch (error) {
      console.error(error);
      content = [el('div', { class: 'card empty-state' }, el('p', {}, 'Không mở được dự án này.'))];
    }
    this.root.replaceChildren(this._head(`Cập nhật ${formatTime(p.updatedAt)}`, back), el('div', { class: 'usage-detail' }, content));
    window.scrollTo({ top: 0 });
  }
}

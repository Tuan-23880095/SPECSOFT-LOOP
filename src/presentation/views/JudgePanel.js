import { card, el, icon } from '../dom.js';
import { SEVERITY_LABELS } from '../stepGuides.js';

/** Bảng 5 AI Judge và danh sách vấn đề. Cùng một thẻ, đặt ở cột giữa (bước 7) hoặc cạnh bản đặc tả. */
export class JudgePanel {
  /**
   * @param {object} deps
   * @param {import('../../domain/contracts.js').IAIJudge[]} deps.judges
   * @param {() => void} deps.onRun
   * @param {(issue: import('../../domain/entities.js').JudgeIssue) => void} deps.onResolve
   */
  constructor({ judges, onRun, onResolve }) {
    this.judges = judges;
    this.onRun = onRun;
    this.onResolve = onResolve;
  }

  build(session) {
    const ran = session.judgeRounds > 0;
    const open = session.judgeIssues.filter((i) => i.status === 'OPEN');
    const status = !ran
      ? 'Chưa chạy phản biện cho dự án này.'
      : open.length
        ? `Vòng ${session.judgeRounds}: còn ${open.length} trên ${session.judgeIssues.length} vấn đề chưa xử lý.`
        : `Vòng ${session.judgeRounds}: không còn vấn đề nào chưa xử lý.`;
    return card(
      'luc',
      'shield',
      '5 AI Judge phản biện',
      el('ul', { class: 'judges' }, this.judges.map((j) => this._judgeRow(j, ran, open))),
      el('p', { class: 'judge-status' }, status),
      el('div', { class: 'issues' }, session.judgeIssues.map((i) => this._issue(i))),
      el('button', { type: 'button', id: 'runJudgesBtn', class: 'btn btn-outline btn-wide', onclick: this.onRun }, ran ? 'Chạy lại 5 AI Judge' : 'Chạy 5 AI Judge')
    );
  }

  _judgeRow(judge, ran, open) {
    const count = open.filter((i) => i.judgeName === judge.judgeName).length;
    const state = !ran ? '' : count ? 'warn' : 'ok';
    return el(
      'li',
      { class: state, title: judge.focusArea },
      el('span', { class: 'dot' }, state === 'ok' ? icon('check') : state === 'warn' ? String(count) : ''),
      judge.judgeName
    );
  }

  _issue(issue) {
    const resolved = issue.status !== 'OPEN';
    return el(
      'article',
      { class: `issue ${resolved ? 'resolved' : ''}` },
      el('p', { class: 'issue-meta' }, el('span', { class: `severity severity-${issue.severity}` }, resolved ? 'Đã xử lý' : `Mức ${SEVERITY_LABELS[issue.severity] || issue.severity}`), `${issue.judgeName}, mục ${issue.targetRef}`),
      el('p', {}, issue.description),
      el('p', { class: 'suggestion' }, `Gợi ý: ${issue.suggestion}`),
      !resolved && el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this.onResolve(issue) }, 'Áp dụng gợi ý vào đặc tả')
    );
  }
}

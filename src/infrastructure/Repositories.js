import { ISpecRepository } from '../domain/contracts.js';
import { SpecSession } from '../domain/entities.js';

/**
 * Repository Pattern: InMemorySpecRepository dùng cho Unit/Integration Tests.
 */
export class InMemorySpecRepository extends ISpecRepository {
  constructor() {
    super();
    /** @type {Map<string, string>} */
    this._store = new Map();
  }

  async save(session) {
    this._store.set(session.id, JSON.stringify(session));
  }

  async findById(sessionId) {
    const raw = this._store.get(sessionId);
    return raw ? new SpecSession(JSON.parse(raw)) : null;
  }

  async listAll() {
    return Array.from(this._store.values()).map((raw) => new SpecSession(JSON.parse(raw)));
  }
}

/**
 * Repository lưu trên trình duyệt (LocalStorage) mô phỏng mô hình SQL + JSON Hybrid:
 * tách riêng bảng quan hệ (sessions, decisions, judge_issues) và spec_document_json.
 */
export class LocalStorageSpecRepository extends ISpecRepository {
  constructor(storageKeyPrefix = 'specsoft_loop_v1') {
    super();
    this.prefix = storageKeyPrefix;
  }

  _readTable(name) {
    if (typeof localStorage === 'undefined') return {};
    try {
      return JSON.parse(localStorage.getItem(`${this.prefix}:${name}`) || '{}');
    } catch {
      return {};
    }
  }

  _writeTable(name, data) {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${this.prefix}:${name}`, JSON.stringify(data));
  }

  async save(session) {
    const sessions = this._readTable('spec_sessions');
    const decisions = this._readTable('decisions');
    const issues = this._readTable('judge_issues');
    const versions = this._readTable('spec_versions');

    sessions[session.id] = {
      id: session.id,
      rawIdea: session.rawIdea,
      currentStep: session.currentStep,
      status: session.status,
      judgeRounds: session.judgeRounds,
      analysis: session.analysis,
      needs: session.needs,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      specDocumentJson: JSON.parse(JSON.stringify(session.document)),
    };
    decisions[session.id] = session.decisions;
    issues[session.id] = session.judgeIssues;
    versions[session.id] = session.versions;

    this._writeTable('spec_sessions', sessions);
    this._writeTable('decisions', decisions);
    this._writeTable('judge_issues', issues);
    this._writeTable('spec_versions', versions);
  }

  async findById(sessionId) {
    const sessions = this._readTable('spec_sessions');
    const row = sessions[sessionId];
    if (!row) return null;
    const decisions = this._readTable('decisions')[sessionId] || [];
    const judgeIssues = this._readTable('judge_issues')[sessionId] || [];
    return new SpecSession({
      id: row.id,
      rawIdea: row.rawIdea,
      currentStep: row.currentStep,
      status: row.status,
      judgeRounds: row.judgeRounds,
      analysis: row.analysis,
      needs: row.needs,
      versions: this._readTable('spec_versions')[sessionId] || [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      document: row.specDocumentJson,
      decisions,
      judgeIssues,
    });
  }

  async listAll() {
    const sessions = this._readTable('spec_sessions');
    const ids = Object.keys(sessions);
    const list = [];
    for (const id of ids) {
      const s = await this.findById(id);
      if (s) list.push(s);
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

/**
 * Decorator Pattern: lưu ở nơi chính như thường, rồi gửi thêm một bản lên máy chủ.
 * Người dùng không phải chờ máy chủ, và chỉ đọc lại từ nơi chính.
 */
export class ArchivedSpecRepository extends ISpecRepository {
  /**
   * @param {ISpecRepository} inner
   * @param {{ send: (session: SpecSession) => Promise<void> }} archive
   */
  constructor(inner, archive) {
    super();
    this.inner = inner;
    this.archive = archive;
  }

  async save(session) {
    await this.inner.save(session);
    this.archive.send(session);
  }

  async findById(sessionId) {
    return this.inner.findById(sessionId);
  }

  async listAll() {
    return this.inner.listAll();
  }
}

/**
 * Chọn nơi lưu phù hợp với trình duyệt: dùng LocalStorage khi được phép,
 * nếu trình duyệt chặn (chế độ riêng tư, khung nhúng) thì lưu tạm trong bộ nhớ.
 */
export function createBrowserRepository() {
  try {
    const probe = '__specsoft_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return new LocalStorageSpecRepository();
  } catch {
    return new InMemorySpecRepository();
  }
}

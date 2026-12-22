const ERRORS = Object.freeze({
  owner_code: 'Mã chủ trang không đúng.',
  not_configured: 'Máy chủ chưa được cài mã chủ trang.',
  storage: 'Máy chủ chưa mở được cơ sở dữ liệu.',
  not_found: 'Không tìm thấy dự án này trên máy chủ.',
});

/** Nơi lưu dự án trên máy chủ của web: ai cũng gửi lên được, chỉ mã chủ trang mới đọc được. */
export class ServerProjectArchive {
  constructor({ endpoint = './api/projects.php' } = {}) {
    this.endpoint = endpoint;
    this._queue = Promise.resolve();
  }

  /** Gửi lần lượt để bản cũ không đè bản mới. Hỏng thì bỏ qua, vì trình duyệt vẫn giữ bản của người dùng. */
  send(session) {
    const body = JSON.stringify(session);
    this._queue = this._queue.then(async () => {
      try {
        await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        // Không có mạng hoặc web chạy trên máy chủ tĩnh.
      }
    });
    return this._queue;
  }

  /** @returns {Promise<object[]>} */
  async list(ownerCode) {
    return (await this._get('', ownerCode)).projects;
  }

  /** @returns {Promise<object>} Dữ liệu để dựng lại SpecSession. */
  async open(id, ownerCode) {
    return (await this._get(`?id=${encodeURIComponent(id)}`, ownerCode)).session;
  }

  async _get(query, ownerCode) {
    // Header chỉ nhận ký tự ASCII; mã có dấu chắc chắn sai nên báo luôn.
    if (!/^[\x21-\x7e]+$/.test(ownerCode)) throw new Error(ERRORS.owner_code);
    let resp;
    try {
      resp = await fetch(this.endpoint + query, { headers: { 'X-Owner-Code': ownerCode }, signal: AbortSignal.timeout(15000) });
    } catch {
      throw new Error('Không kết nối được tới máy chủ.');
    }
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data) throw new Error(ERRORS[data?.error] || `Máy chủ báo lỗi ${resp.status}.`);
    return data;
  }
}

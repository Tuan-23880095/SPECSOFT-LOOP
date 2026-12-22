const NAME = 'specsoft:ai-settings';
export const PROVIDER_TYPES = Object.freeze(['demo', 'server', 'gemini', 'ollama', 'openai']);

/**
 * Nhớ nguồn AI và API key ngay trong trình duyệt của người dùng, không gửi về máy chủ của web.
 * - Mặc định: key nằm trong sessionStorage, còn khi tải lại trang và mất khi đóng thẻ.
 * - Người dùng chọn nhớ: key nằm trong localStorage, còn cho đến khi bấm xóa.
 * Với nguồn 'server' (Gemini dùng chung), key ở đây là mã truy cập, không phải API key.
 * Mỗi nguồn AI giữ key riêng để key của nơi này không bị gửi sang nơi khác.
 */
export class AiSettingsStore {
  /** @param {{ persistent?: () => Storage, temporary?: () => Storage }} [storages] Hàm lấy nơi lưu, vì trình duyệt có thể chặn ngay lúc truy cập. */
  constructor({ persistent = () => globalThis.localStorage, temporary = () => globalThis.sessionStorage } = {}) {
    this._persistent = persistent;
    this._temporary = temporary;
  }

  /** @returns {{ type: string, remember: boolean, keys: Record<string, string> }} */
  load() {
    const saved = this._read(this._persistent);
    const remember = saved.remember === true;
    const source = remember ? saved : this._read(this._temporary);
    const keys = Object.fromEntries(Object.entries(source.keys || {}).filter(([, key]) => typeof key === 'string' && key));
    return { type: PROVIDER_TYPES.includes(source.type) ? source.type : 'demo', remember, keys };
  }

  /** @returns {boolean} false khi trình duyệt không cho lưu. */
  save({ type, remember, keys }) {
    const [target, other] = remember ? [this._persistent, this._temporary] : [this._temporary, this._persistent];
    this._remove(other);
    try {
      target().setItem(NAME, JSON.stringify({ type, remember, keys }));
      return true;
    } catch {
      return false;
    }
  }

  _read(storage) {
    try {
      return JSON.parse(storage().getItem(NAME)) || {};
    } catch {
      return {};
    }
  }

  _remove(storage) {
    try {
      storage().removeItem(NAME);
    } catch {
      // Trình duyệt chặn nơi lưu này thì cũng không có gì để xóa.
    }
  }
}

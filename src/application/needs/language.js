/** Tiện ích so khớp cụm từ tiếng Việt, dùng chung cho mọi phần đọc lời khách. */

/** \b của JavaScript không hiểu chữ có dấu, nên tự chặn hai đầu bằng \p{L}. */
export const phrasePattern = (source) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'giu');

const NEGATION = /(?<!\p{L})(?:không|chưa|chẳng|đừng|khỏi)(?:\s+(?:cần|muốn|phải|quá|thấy|có|thực sự|quan trọng))*\s*$/iu;

/** Lần xuất hiện đầu tiên không bị phủ định, vd bỏ qua "bảo mật" trong "không cần bảo mật". */
export function findPhrase(text, pattern) {
  for (const match of text.matchAll(pattern)) {
    if (!NEGATION.test(text.slice(0, match.index))) return { quote: match[0].trim(), end: match.index + match[0].length };
  }
  return null;
}

export const normalizeText = (text) => String(text).normalize('NFC').replace(/\s+/g, ' ').trim();
export const lower = (text) => text.toLocaleLowerCase('vi');

/** Khách chưa xác nhận thì không bao giờ hiện quá 95%, vì các hệ số chỉ là giả định. */
export const percent = (p) => `${Math.min(95, Math.round(p * 100))}%`;

const GENERIC_TERMS = Object.freeze({ org: 'tổ chức', client: 'khách hàng', record: 'dữ liệu' });

/** Điền {org}, {client}, {record} bằng từ đúng lĩnh vực của khách rồi viết hoa đầu câu. */
export function fillTerms(template, terms = {}) {
  const text = template.replace(/\{(org|client|record)\}/g, (_, key) => terms[key] || GENERIC_TERMS[key]);
  return text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);
}

import { Scene } from '../../domain/Scene.js';

export const WIDTH = 960;
export const MARGIN = 36;
export const CONTENT = WIDTH - 2 * MARGIN;

/** Độ rộng ước lượng của một ký tự, tính theo cỡ chữ. Cố ý ước dư để chữ không tràn khung. */
function charWidth(char) {
  const base = char.normalize('NFD')[0];
  if (/[\sijltfrI.,:;'"!|()[\]]/.test(base)) return 0.36;
  if (/[mwMW@%]/.test(base)) return 0.92;
  if (/[A-ZĐ]/.test(base)) return 0.72;
  return 0.6;
}

export function textWidth(text, size) {
  return [...text.normalize('NFC')].reduce((sum, c) => sum + charWidth(c), 0) * size;
}

/** Ngắt chữ thành nhiều dòng vừa `maxWidth`; dòng cuối có dấu … nếu vượt `maxLines`. */
export function wrapText(text, maxWidth, size, maxLines = 3) {
  const fits = (s) => textWidth(s, size) <= maxWidth;
  const lines = [];
  let line = '';
  for (let word of String(text).trim().split(/\s+/)) {
    if (line && fits(`${line} ${word}`)) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    // Một từ dài hơn cả dòng (đường dẫn, mã) thì phải cắt giữa từ.
    while (!fits(word)) {
      let cut = word.length - 1;
      while (cut > 1 && !fits(word.slice(0, cut))) cut -= 1;
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  let last = lines[maxLines - 1];
  while (last && !fits(`${last}…`)) last = last.slice(0, -1);
  return [...lines.slice(0, maxLines - 1), `${last.trimEnd()}…`];
}

/** Builder Pattern: dựng Scene từ các khối quen thuộc (hộp, người, mũi tên) thay vì từng nét. */
export class SceneBuilder {
  constructor(id, title, caption) {
    this.id = id;
    this.title = title;
    this.shapes = [];
    const lines = wrapText(caption, CONTENT, 15, 2);
    this.text(MARGIN, 44, [title], { size: 26, weight: 600, color: 'lam', font: 'ten' });
    this.text(MARGIN, 70, lines, { size: 15, color: 'phu' });
    /** Tung độ bắt đầu phần thân hình. */
    this.top = 70 + lines.length * 21 + 8;
  }

  add(shape) {
    this.shapes.push(shape);
    return this;
  }

  /** `y` là đường chân chữ của dòng đầu. */
  text(x, y, lines, { size = 15, weight = 400, color = 'muc', anchor = 'start', font = 'noiDung' } = {}) {
    return this.add({ type: 'text', x, y, lines, size, weight, color, anchor, font, lineHeight: size * 1.4 });
  }

  /** Khối chữ canh giữa cả hai chiều quanh (cx, cy). */
  label(cx, cy, text, { maxWidth, maxLines = 3, size = 15, ...style }) {
    const lines = wrapText(text, maxWidth, size, maxLines);
    const y = cy - ((lines.length - 1) * size * 1.4) / 2 + size * 0.36;
    return this.text(cx, y, lines, { size, anchor: 'middle', ...style });
  }

  box(x, y, w, h, { fill = 'trang', stroke = 'vien', dashed = false, radius = 12 } = {}) {
    return this.add({ type: 'rect', x, y, w, h, radius, fill, stroke, dashed });
  }

  circle(cx, cy, r, { fill = 'trang', stroke = null } = {}) {
    return this.add({ type: 'ellipse', cx, cy, rx: r, ry: r, fill, stroke });
  }

  ellipse(cx, cy, rx, ry, { fill = 'trang', stroke = 'vien' } = {}) {
    return this.add({ type: 'ellipse', cx, cy, rx, ry, fill, stroke });
  }

  path(d, { stroke = null, fill = null, width = 2, dashed = false, arrow = false } = {}) {
    return this.add({ type: 'path', d, stroke, fill, width, dashed, arrow });
  }

  arrow(x1, y1, x2, y2, { color = 'net', ...style } = {}) {
    return this.path(`M${x1} ${y1}L${x2} ${y2}`, { stroke: color, arrow: true, ...style });
  }

  icon(name, x, y, size, color) {
    return this.add({ type: 'icon', name, x, y, size, color });
  }

  /** Hình người, đỉnh đầu ở `y`, cao 64. */
  person(cx, y, color = 'lam') {
    this.circle(cx, y + 15, 14, { fill: color });
    return this.path(`M${cx - 26} ${y + 64}c0-20 10-30 26-30s26 10 26 30z`, { fill: color });
  }

  /** Ô nét đứt cho phần khách hàng chưa chốt. */
  pending(x, y, w, h, message) {
    this.box(x, y, w, h, { fill: 'giay', stroke: 'net', dashed: true });
    return this.label(x + w / 2, y + h / 2, message, { maxWidth: w - 24, color: 'phu', maxLines: 2 });
  }

  build(bottom) {
    return new Scene({ id: this.id, title: this.title, width: WIDTH, height: Math.ceil(bottom + 28), shapes: this.shapes });
  }
}

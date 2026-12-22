import { ISceneRenderer } from '../domain/contracts.js';

/** Bảng màu theo bộ nhận diện; tên *Nhat là nền nhạt của cùng sắc. */
const PALETTE = Object.freeze({
  trang: '#ffffff', giay: '#f6f7f3', muc: '#10212b', phu: '#4c5f6b', net: '#94a3ad', vien: '#d5dce1',
  lam: '#1f4e79', lamNhat: '#e6edf4', suong: '#2f6db0', suongNhat: '#eaf1f8',
  luc: '#0f6b55', lucNhat: '#e8f3ef', lucNon: '#46a385',
  son: '#a93619', sonNhat: '#fbeeea', vang: '#d6a130', vangNhat: '#fdf8ec', nau: '#8a6210',
});

const FONTS = Object.freeze({
  ten: "'Source Serif 4', Georgia, serif",
  noiDung: "'Be Vietnam Pro', 'Segoe UI', system-ui, sans-serif",
});

/** Biểu tượng nét mảnh trên khung 24 × 24. */
const ICONS = Object.freeze({
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2.500',
  check: 'M4 4h16v16H4zM8 12.300l2.800 2.800L16 9.500',
  tick: 'M5 12.500l4.700 4.700L19.500 7',
  calendar: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V8M15.500 3.500V8M8 14h2M14 14h2',
  chart: 'M4 4v16h16M8.500 16v-4M12.500 16V8M16.500 16v-6',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4',
  profile: 'M3.500 5h17v14h-17zM13.500 10h4M13.500 14h4M6 16c.2-2 1.200-3 2.700-3s2.500 1 2.700 3M8.700 11.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400z',
  cart: 'M3 4.500h2.500l2 11h10l2-8H6.300M9 19.500v.1M16 19.500v.1',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L21 21',
  flow: 'M3.500 4h7v5h-7zM13.500 15h7v5h-7zM7 9v8.500h6.500',
  doc: 'M6 3h8.500L19 7.500V21H6zM14 3v5h5M9 12.500h7M9 16.500h7',
  edit: 'M4 20l1-4.500L16 4.500l3.500 3.500-11 11zM13.500 7l3.500 3.500',
  users: 'M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c.3-4 2.800-6 6.500-6s6.200 2 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14.300c2.300.7 3.700 2.600 4 5.700',
  screen: 'M3 4.500h18v12H3zM9 20.500h6M12 16.500v4',
  gear: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
  database: 'M4.500 6c0-1.700 3.400-3 7.500-3s7.500 1.300 7.500 3-3.400 3-7.500 3-7.500-1.300-7.500-3zM4.500 6v12c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3V6M4.500 12c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3',
});

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Bỏ cả ký tự điều khiển, vì chỉ một ký tự như vậy cũng làm hỏng toàn bộ XML. */
const escapeXml = (text) => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

const n = (value) => Number(value.toFixed(1));
const color = (name) => (name ? PALETTE[name] : 'none');

const DRAW = {
  rect: (s) => `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" rx="${s.radius}" fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="1.5"${s.dashed ? ' stroke-dasharray="6 5"' : ''}/>`,
  ellipse: (s) => `<ellipse cx="${n(s.cx)}" cy="${n(s.cy)}" rx="${n(s.rx)}" ry="${n(s.ry)}" fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="1.5"/>`,
  path: (s, id) =>
    `<path d="${s.d}" fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="${s.width}"${s.dashed ? ' stroke-dasharray="6 5"' : ''}${s.arrow ? ` marker-end="url(#${id}-${s.stroke})"` : ''}/>`,
  icon: (s) =>
    `<path transform="translate(${n(s.x)} ${n(s.y)}) scale(${n(s.size) / 24})" d="${ICONS[s.name]}" fill="none" stroke="${color(s.color)}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
  text: (s) =>
    `<text font-family="${FONTS[s.font]}" font-size="${s.size}" font-weight="${s.weight}" fill="${color(s.color)}" text-anchor="${s.anchor}">${s.lines
      .map((line, i) => `<tspan x="${n(s.x)}" y="${n(s.y + i * s.lineHeight)}">${escapeXml(line)}</tspan>`)
      .join('')}</text>`,
};

/** Đổi Scene thành một tài liệu SVG độc lập, dùng được cả trên trang lẫn khi tải về. */
export class SvgSceneRenderer extends ISceneRenderer {
  render(scene) {
    const id = `hinh-${scene.id}`;
    const heads = [...new Set(scene.shapes.filter((s) => s.arrow).map((s) => s.stroke))];
    const markers = heads
      .map((c) => `<marker id="${id}-${c}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="${color(c)}"/></marker>`)
      .join('');
    // Chữ thật đã nằm trong hình, nên trình đọc màn hình vẫn đọc được nội dung.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.width} ${scene.height}" width="${scene.width}" height="${scene.height}" role="group" aria-label="${escapeXml(scene.title)}"><defs>${markers}</defs><rect width="100%" height="100%" fill="#ffffff"/>${scene.shapes
      .map((s) => DRAW[s.type](s, id))
      .join('')}</svg>`;
  }
}

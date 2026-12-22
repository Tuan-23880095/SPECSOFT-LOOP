const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Tạo phần tử DOM. Chuỗi luôn thành text node nên dữ liệu từ người dùng hay AI
 * không bao giờ được hiểu là HTML.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && !key.startsWith('aria')) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

/** Thẻ có tiêu đề kèm biểu tượng; tone: suong | luc | lam. */
export function card(tone, iconName, title, ...children) {
  return el(
    'section',
    { class: `card tone-${tone}` },
    el('h2', { class: 'card-title' }, el('span', { class: 'title-icon' }, icon(iconName)), title),
    children
  );
}

export function formatTime(iso) {
  return new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

let toastTimer = 0;
export function toast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 3500);
}

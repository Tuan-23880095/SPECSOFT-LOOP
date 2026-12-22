import { el, icon, toast } from '../dom.js';

function toSvgNode(markup) {
  return document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true);
}

function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function toPng(markup, { width, height }) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();
  const canvas = el('canvas', { width: width * 2, height: height * 2 });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh PNG'))), 'image/png');
  });
}

/** Hình minh họa vẽ từ bản đặc tả, kèm chế độ trình bày toàn màn hình cho khách hàng. */
export class IllustrationPanel {
  /**
   * @param {object} deps
   * @param {import('../../application/illustrations/Illustrators.js').IllustrationRegistry} deps.registry
   * @param {import('../../domain/contracts.js').ISceneRenderer} deps.renderer
   */
  constructor({ root, dialog, registry, renderer }) {
    this.root = root;
    this.dialog = dialog;
    this.registry = registry;
    this.renderer = renderer;
    this.figures = [];
    this.current = null;
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') this._move(1);
      if (e.key === 'ArrowLeft') this._move(-1);
    });
  }

  render(session) {
    this.projectTitle = session.document.projectTitle;
    this.figures = this.registry.drawAll(session.document).map((scene) => ({ scene, markup: this.renderer.render(scene) }));
    this.root.classList.toggle('hidden', !this.figures.length);
    if (!this.figures.length) return;
    if (this._index() < 0) this.current = this.figures[0].scene.id;

    this.tabs = this.figures.map(({ scene }) =>
      el('button', { type: 'button', class: 'tab', 'aria-pressed': 'false', onclick: () => this._select(scene.id) }, scene.title)
    );
    this.nodes = this.figures.map(({ markup }) => el('div', { class: 'figure', tabindex: '0' }, toSvgNode(markup)));
    this.root.replaceChildren(
      el(
        'div',
        { class: 'illustration-head' },
        el('div', {}, el('h2', {}, 'Hình minh họa cho khách hàng'), el('p', {}, 'Tự vẽ từ các câu đã trả lời và cập nhật sau mỗi bước.')),
        el(
          'div',
          { class: 'export-actions' },
          el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this._download('svg') }, 'Tải SVG'),
          el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this._download('png') }, 'Tải PNG'),
          el('button', { type: 'button', class: 'btn btn-primary', onclick: () => this._present() }, icon('target'), 'Trình bày')
        )
      ),
      el('div', { class: 'tabs', role: 'group', 'aria-label': 'Chọn hình' }, this.tabs),
      ...this.nodes
    );
    this._select(this.current);
  }

  _index() {
    return this.figures.findIndex((f) => f.scene.id === this.current);
  }

  _select(id) {
    this.current = id;
    const index = this._index();
    this.tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === index)));
    this.nodes.forEach((node, i) => node.classList.toggle('figure-off', i !== index));
  }

  _move(offset) {
    const next = this.figures[this._index() + offset];
    if (!next) return;
    this._select(next.scene.id);
    this._renderSlide();
  }

  _present() {
    this.position = el('span', { 'aria-live': 'polite' });
    this.stage = el('div', { class: 'stage' });
    this.prev = el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this._move(-1) }, 'Hình trước');
    this.next = el('button', { type: 'button', class: 'btn btn-primary', onclick: () => this._move(1) }, 'Hình sau');
    this.dialog.replaceChildren(
      el(
        'div',
        { class: 'present-bar' },
        el('strong', {}, this.projectTitle),
        this.position,
        el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => this.dialog.close() }, 'Đóng')
      ),
      this.stage,
      el('div', { class: 'present-bar present-nav' }, this.prev, this.next)
    );
    this._renderSlide();
    this.dialog.showModal();
    this.next.focus();
  }

  _renderSlide() {
    const index = this._index();
    this.stage.replaceChildren(toSvgNode(this.figures[index].markup));
    this.stage.scrollTo({ top: 0 });
    this.position.textContent = `Hình ${index + 1} trên ${this.figures.length}`;
    // aria-disabled thay cho disabled để nút không mất tiêu điểm khi tới hình cuối.
    this.prev.setAttribute('aria-disabled', String(index === 0));
    this.next.setAttribute('aria-disabled', String(index === this.figures.length - 1));
  }

  async _download(format) {
    const { scene, markup } = this.figures[this._index()];
    try {
      const blob = format === 'svg' ? new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }) : await toPng(markup, scene);
      save(blob, `${scene.id}.${format}`);
    } catch (error) {
      console.error(error);
      toast('Chưa tạo được ảnh. Hãy thử tải dạng SVG.');
    }
  }
}

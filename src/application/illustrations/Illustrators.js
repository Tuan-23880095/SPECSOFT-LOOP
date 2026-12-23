import { IIllustrator } from '../../domain/contracts.js';
import { Risk, RiskLevel } from '../../domain/entities.js';
import { CONTENT, MARGIN, SceneBuilder, WIDTH, wrapText } from './SceneBuilder.js';
import { RuleKind, approvalRoles, capitalize, ruleKindOf, splitFlow, toText, toTextList, topicOf } from './vocabulary.js';

const ACTOR_COLORS = ['lam', 'luc', 'suong', 'nau'];
const colorAt = (i) => ACTOR_COLORS[i % ACTOR_COLORS.length];

/** Chia `items` thành các hàng tối đa `size` phần tử. */
const inRows = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/** Giữ tối đa `max` mục và nói rõ còn bao nhiêu mục không vẽ. */
function limit(items, max) {
  return { shown: items.slice(0, max), hidden: Math.max(0, items.length - max) };
}

function noteHidden(b, y, hidden, noun) {
  if (!hidden) return y;
  b.text(MARGIN, y + 24, [`Còn ${hidden} ${noun} khác trong bản đặc tả.`], { color: 'phu' });
  return y + 28;
}

/**
 * Strategy Pattern: mỗi lớp vẽ một góc nhìn của cùng một SpecDocument.
 * Hình chỉ dùng dữ liệu có trong đặc tả; phần chưa chốt được vẽ nét đứt.
 */
class BaseIllustrator extends IIllustrator {
  constructor(id, title) {
    super();
    this._id = id;
    this._title = title;
  }

  get id() {
    return this._id;
  }

  get title() {
    return this._title;
  }
}

export class OverviewIllustrator extends BaseIllustrator {
  constructor() {
    super('tong-the', 'Bức tranh tổng thể');
  }

  canDraw(doc) {
    return Boolean(doc.scope);
  }

  draw(doc) {
    const b = new SceneBuilder(this.id, this.title, 'Ai sẽ dùng hệ thống, hệ thống làm được gì và giải quyết vấn đề nào.');
    const center = WIDTH / 2;
    const { shown: actors, hidden: moreActors } = limit(toTextList(doc.actors), 6);
    const { shown: features, hidden: moreFeatures } = limit(toTextList(doc.features), 8);

    let y = b.top + 8;
    const bandTop = y + 172;
    if (actors.length) {
      const slot = CONTENT / actors.length;
      actors.forEach((name, i) => {
        const x = MARGIN + slot * (i + 0.5);
        b.person(x, y, colorAt(i));
        b.label(x, y + 92, name, { maxWidth: slot - 14, maxLines: 2, weight: 600 });
        b.arrow(x, y + 120, x, bandTop - 6);
      });
    } else {
      b.pending(center - 200, y + 20, 400, 76, 'Chưa chốt ai sẽ dùng hệ thống');
      b.arrow(center, y + 108, center, bandTop - 6, { dashed: true });
    }

    const titleLines = wrapText(toText(doc.projectTitle), CONTENT - 60, 22, 2);
    const scopeLines = wrapText(`Phạm vi: ${toText(doc.scope)}`, CONTENT - 60, 15, 2);
    const bandHeight = 34 + titleLines.length * 31 + scopeLines.length * 21;
    b.box(MARGIN, bandTop, CONTENT, bandHeight, { fill: 'lam', stroke: null });
    b.text(center, bandTop + 38, titleLines, { size: 22, weight: 600, color: 'trang', anchor: 'middle', font: 'ten' });
    b.text(center, bandTop + 38 + titleLines.length * 31 - 4, scopeLines, { color: 'trang', anchor: 'middle' });

    y = bandTop + bandHeight + 40;
    if (features.length) {
      const perRow = features.length > 4 ? Math.ceil(features.length / 2) : features.length;
      const rows = inRows(features, perRow);
      const w = (CONTENT - 16 * (perRow - 1)) / perRow;
      rows.forEach((row, r) => {
        const rowWidth = row.length * w + (row.length - 1) * 16;
        row.forEach((name, i) => {
          const x = center - rowWidth / 2 + i * (w + 16);
          if (r === 0) b.arrow(x + w / 2, y - 38, x + w / 2, y - 6);
          b.box(x, y, w, 124, { fill: 'lucNhat', stroke: 'luc' });
          b.icon(topicOf(name).icon, x + w / 2 - 18, y + 16, 36, 'luc');
          b.label(x + w / 2, y + 87, name, { maxWidth: w - 22, maxLines: 3, size: 14, weight: 600 });
        });
        y += 140;
      });
      y -= 16;
    } else {
      b.arrow(center, y - 38, center, y - 6, { dashed: true });
      b.pending(center - 200, y, 400, 76, 'Chưa chốt chức năng nào làm trước');
      y += 76;
    }
    y = noteHidden(b, y, moreActors, 'nhóm người dùng');
    y = noteHidden(b, y, moreFeatures, 'chức năng');

    const problems = toTextList(doc.keyProblems).slice(0, 4);
    if (problems.length) {
      y += 44;
      b.text(MARGIN, y, ['Vấn đề cần giải quyết'], { size: 18, weight: 600, color: 'son', font: 'ten' });
      y += 28;
      for (const problem of problems) {
        const lines = wrapText(problem, CONTENT - 24, 15, 2);
        b.circle(MARGIN + 5, y - 5, 4, { fill: 'son' });
        b.text(MARGIN + 20, y, lines);
        y += lines.length * 21 + 5;
      }
      y -= 20;
    }
    return b.build(y);
  }
}

/** Khung cửa sổ và các mảng xám thay cho nội dung, để không bịa ra dữ liệu mẫu. */
const SCREENS = {
  login(b, x, y, w) {
    const left = x + w / 2 - 105;
    b.icon('lock', x + w / 2 - 15, y + 8, 30, 'suong');
    ['Tên đăng nhập', 'Mật khẩu'].forEach((name, i) => {
      b.box(left, y + 50 + i * 44, 210, 34, { stroke: 'net', radius: 6 });
      b.text(left + 12, y + 72 + i * 44, [name], { size: 13, color: 'phu' });
    });
    b.box(left, y + 140, 210, 34, { fill: 'luc', stroke: null, radius: 6 });
    b.label(x + w / 2, y + 157, 'Đăng nhập', { maxWidth: 200, size: 13, weight: 600, color: 'trang' });
  },
  table(b, x, y, w) {
    b.box(x, y, w - 122, 28, { stroke: 'net', radius: 6 });
    b.icon('search', x + 8, y + 5, 18, 'phu');
    b.box(x + w - 108, y, 108, 28, { fill: 'luc', stroke: null, radius: 6 });
    b.label(x + w - 54, y + 14, 'Thêm mới', { maxWidth: 100, size: 13, weight: 600, color: 'trang' });
    b.box(x, y + 40, w, 26, { fill: 'suongNhat', stroke: null, radius: 4 });
    for (let r = 0; r < 5; r += 1) {
      const rowY = y + 47 + r * 27;
      [0, 0.32, 0.58, 0.82].forEach((c, i) => {
        b.box(x + 10 + c * w, rowY, [90, 70, 62, 44][i] - ((r * 13 + i * 7) % 20), 11, { fill: r ? 'vien' : 'suong', stroke: null, radius: 5 });
      });
    }
  },
  report(b, x, y, w) {
    for (let i = 0; i < 3; i += 1) {
      const bx = x + (i * (w + 10)) / 3;
      const bw = (w - 20) / 3;
      b.box(bx, y, bw, 46, { fill: 'suongNhat', stroke: null, radius: 6 });
      b.box(bx + 10, y + 10, bw * 0.55, 8, { fill: 'net', stroke: null, radius: 4 });
      b.box(bx + 10, y + 25, bw * 0.35, 12, { fill: 'suong', stroke: null, radius: 4 });
    }
    const base = y + 176;
    [52, 78, 64, 98, 84, 110].forEach((h, i) => {
      const step = (w - 20) / 6;
      b.box(x + 18 + i * step, base - h, step - 22, h, { fill: i % 2 ? 'lucNon' : 'luc', stroke: null, radius: 3 });
    });
    b.path(`M${x} ${base}h${w}`, { stroke: 'net' });
  },
  calendar(b, x, y, w) {
    const cell = w / 7;
    ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach((day, i) => b.label(x + cell * (i + 0.5), y + 8, day, { maxWidth: cell, size: 13, weight: 600, color: 'phu' }));
    const busy = new Map([[1, 'suong'], [4, 'luc'], [9, 'luc'], [10, 'suong'], [16, 'suong'], [19, 'luc'], [22, 'luc']]);
    for (let i = 0; i < 28; i += 1) {
      const cx = x + (i % 7) * cell;
      const cy = y + 24 + Math.floor(i / 7) * 39;
      b.box(cx + 2, cy, cell - 4, 35, { stroke: 'vien', radius: 4 });
      if (busy.has(i)) b.box(cx + 7, cy + 11, cell - 14, 13, { fill: busy.get(i), stroke: null, radius: 4 });
    }
  },
  checklist(b, x, y, w) {
    for (let r = 0; r < 4; r += 1) {
      const rowY = y + r * 35;
      b.circle(x + 14, rowY + 14, 11, { fill: 'suongNhat' });
      b.box(x + 36, rowY + 9, 150 - ((r * 23) % 50), 11, { fill: 'vien', stroke: null, radius: 5 });
      const done = r !== 2;
      b.box(x + w - 28, rowY + 2, 24, 24, { fill: done ? 'luc' : 'trang', stroke: done ? null : 'net', radius: 6 });
      if (done) b.icon('tick', x + w - 25, rowY + 5, 18, 'trang');
    }
    b.box(x + w - 108, y + 146, 108, 30, { fill: 'luc', stroke: null, radius: 6 });
    b.label(x + w - 54, y + 161, 'Lưu', { maxWidth: 100, size: 13, weight: 600, color: 'trang' });
  },
  feed(b, x, y, w) {
    for (let r = 0; r < 3; r += 1) {
      const rowY = y + r * 60;
      b.box(x, rowY, w, 51, { fill: r ? 'trang' : 'suongNhat', stroke: r ? 'vien' : null, radius: 8 });
      b.icon('bell', x + 13, rowY + 13, 25, r ? 'phu' : 'suong');
      b.box(x + 52, rowY + 13, 150 + r * 22, 10, { fill: r ? 'net' : 'suong', stroke: null, radius: 5 });
      b.box(x + 52, rowY + 31, w - 90 - r * 40, 8, { fill: 'vien', stroke: null, radius: 4 });
    }
  },
  profile(b, x, y, w) {
    b.box(x, y, 116, 140, { fill: 'suongNhat', stroke: null, radius: 8 });
    b.person(x + 58, y + 38, 'suong');
    for (let r = 0; r < 4; r += 1) {
      const rowY = y + r * 37;
      b.box(x + 134, rowY, 72 - ((r * 11) % 26), 8, { fill: 'net', stroke: null, radius: 4 });
      b.box(x + 134, rowY + 12, w - 134, 18, { stroke: 'vien', radius: 4 });
    }
    b.box(x + w - 108, y + 150, 108, 28, { fill: 'luc', stroke: null, radius: 6 });
    b.label(x + w - 54, y + 164, 'Lưu', { maxWidth: 100, size: 13, weight: 600, color: 'trang' });
  },
};

export class ScreenSketchIllustrator extends BaseIllustrator {
  constructor() {
    super('man-hinh', 'Phác thảo màn hình');
  }

  canDraw(doc) {
    return toTextList(doc.uiScreens).length + toTextList(doc.features).length > 0;
  }

  draw(doc) {
    const confirmed = toTextList(doc.uiScreens);
    const names = confirmed.length ? confirmed : toTextList(doc.features);
    const { shown, hidden } = limit(names.map((n) => capitalize(n.replace(/^màn hình\s+/i, ''))), 6);
    const b = new SceneBuilder(
      this.id,
      this.title,
      confirmed.length
        ? 'Bố cục dự kiến của từng màn hình trong bản đặc tả. Mảng xám là chỗ của dữ liệu thật, chưa phải thiết kế cuối.'
        : 'Hình dung ban đầu từ các chức năng đã chọn. Danh sách màn hình chính thức được chốt ở bước Xây dựng đặc tả.'
    );
    const gap = 24;
    const w = (CONTENT - gap) / 2;
    const h = 256;
    shown.forEach((name, i) => {
      const x = MARGIN + (i % 2) * (w + gap);
      const y = b.top + 8 + Math.floor(i / 2) * (h + gap);
      b.box(x, y, w, h, { stroke: 'net' });
      b.path(`M${x} ${y + 46}v-34a12 12 0 0 1 12-12h${w - 24}a12 12 0 0 1 12 12v34z`, { fill: 'lam' });
      b.text(x + 18, y + 29, wrapText(name, w - 36, 15, 1), { weight: 600, color: 'trang' });
      SCREENS[topicOf(name).screen](b, x + 20, y + 64, w - 40);
    });
    const rows = Math.ceil(shown.length / 2);
    return b.build(noteHidden(b, b.top + 8 + rows * (h + gap) - gap, hidden, 'màn hình'));
  }
}

export class RuleFlowIllustrator extends BaseIllustrator {
  constructor() {
    super('quy-tac', 'Quy tắc xử lý');
  }

  canDraw(doc) {
    return doc.businessRules.length > 0;
  }

  draw(doc) {
    const b = new SceneBuilder(this.id, this.title, 'Điều gì được phép, điều gì phải chờ và điều gì bị chặn.');
    const { shown, hidden } = limit(doc.businessRules, 4);
    let y = b.top + 8;
    for (const rule of shown) y = this._drawRule(b, y, rule, toTextList(doc.actors)) + 20;
    return b.build(noteHidden(b, y - 20, hidden, 'quy tắc'));
  }

  _drawRule(b, y, rule, actors) {
    const statement = toText(rule.statement);
    const lines = wrapText(statement, CONTENT - 48, 15, 4);
    const kind = ruleKindOf(statement);
    const flowTop = y + 70 + lines.length * 21;
    const height = flowTop - y + { [RuleKind.APPROVAL]: 160, [RuleKind.LOCKED]: 106, [RuleKind.FREE]: 106, [RuleKind.OTHER]: -8 }[kind];
    b.box(MARGIN, y, CONTENT, height);
    b.text(MARGIN + 24, y + 34, wrapText(`${rule.id}. ${toText(rule.title)}`, CONTENT - 48, 17, 1), { size: 17, weight: 600, color: 'lam' });
    b.text(MARGIN + 24, y + 60, lines);
    if (kind === RuleKind.APPROVAL) this._approval(b, flowTop, approvalRoles(statement, actors));
    if (kind === RuleKind.LOCKED) this._locked(b, flowTop, /điều chỉnh/i.test(statement));
    if (kind === RuleKind.FREE) {
      this._chain(b, flowTop, [
        { icon: 'doc', text: 'Dữ liệu đã chốt', tone: 'suong' },
        { icon: 'edit', text: 'Sửa trực tiếp, không cần chờ', tone: 'luc' },
      ]);
    }
    return y + height;
  }

  _approval(b, y, { requester, approver }) {
    const mid = y + 78;
    const step = (cx, name, action, color) => {
      b.person(cx, mid - 60, color);
      b.label(cx, mid + 24, name, { maxWidth: 200, maxLines: 2, weight: 600 });
      b.label(cx, mid + 60, action, { maxWidth: 200, maxLines: 1, size: 14, color: 'phu' });
    };
    step(150, requester, 'Gửi yêu cầu', 'suong');
    step(390, approver, 'Xem xét yêu cầu', 'lam');
    b.arrow(196, mid - 26, 344, mid - 26);
    b.arrow(436, mid - 26, 508, mid - 26);
    const cx = 576;
    const cy = mid - 26;
    b.path(`M${cx} ${cy - 46}l64 46-64 46-64-46z`, { fill: 'vangNhat', stroke: 'vang' });
    b.label(cx, cy, 'Đồng ý?', { maxWidth: 96, weight: 600 });
    const outcome = (oy, icon, text, color, nhat, answer) => {
      b.path(`M${cx + 34} ${oy < cy ? cy - 22 : cy + 22}L${cx + 60} ${oy}H708`, { stroke: color, arrow: true });
      b.text(cx + 66, oy - 8, [answer], { size: 14, weight: 600, color });
      b.box(714, oy - 26, 190, 52, { fill: nhat, stroke: color });
      b.icon(icon, 726, oy - 12, 24, color);
      b.text(760, oy + 5, [text], { weight: 600 });
    };
    outcome(cy - 38, 'tick', 'Được thực hiện', 'luc', 'lucNhat', 'Có');
    outcome(cy + 50, 'lock', 'Giữ nguyên', 'son', 'sonNhat', 'Không');
  }

  _locked(b, y, hasAdjustment) {
    this._chain(b, y, [
      { icon: 'doc', text: 'Dữ liệu đã chốt', tone: 'suong' },
      { icon: 'lock', text: 'Khóa, không sửa trực tiếp', tone: 'son' },
      ...(hasAdjustment ? [{ icon: 'edit', text: 'Tạo bản ghi điều chỉnh mới', tone: 'luc' }] : []),
    ]);
  }

  _chain(b, y, nodes) {
    const w = 250;
    const gap = 45;
    const start = (WIDTH - nodes.length * w - (nodes.length - 1) * gap) / 2;
    nodes.forEach(({ icon, text, tone }, i) => {
      const x = start + i * (w + gap);
      if (i) b.arrow(x - gap + 6, y + 45, x - 6, y + 45);
      b.box(x, y + 8, w, 74, { fill: `${tone}Nhat`, stroke: tone });
      b.icon(icon, x + 18, y + 31, 28, tone);
      const lines = wrapText(text, w - 74, 15, 2);
      b.text(x + 60, y + 50 - (lines.length - 1) * 10.5, lines, { weight: 600 });
    });
  }
}

export class RoleTaskIllustrator extends BaseIllustrator {
  constructor() {
    super('ai-lam-gi', 'Ai làm việc gì');
  }

  canDraw(doc) {
    return doc.useCases.length > 0;
  }

  draw(doc) {
    const b = new SceneBuilder(
      this.id,
      this.title,
      'Đường nối cho biết mỗi nhóm người dùng làm được việc nào (sơ đồ Use Case). Người đứng riêng là chưa có việc nào trong đặc tả.'
    );
    const { shown: useCases, hidden } = limit(doc.useCases, 10);
    const actors = toTextList(doc.actors);
    const links = useCases.map((u) =>
      toText(u.actor)
        .split(/\s*[,;/&]\s*|\s+và\s+/)
        .filter(Boolean)
        .map((name) => {
          const found = actors.findIndex((a) => a.toLowerCase() === name.toLowerCase());
          return found >= 0 ? found : actors.push(name) - 1;
        })
    );
    const top = b.top + 8;
    const bodyHeight = Math.max(actors.length * 116, useCases.length * 74 + 66);
    const frame = { x: 380, w: WIDTH - MARGIN - 380 };
    b.box(frame.x, top, frame.w, bodyHeight, { fill: 'giay', stroke: 'lam' });
    b.text(frame.x + 22, top + 32, wrapText(toText(doc.projectTitle), frame.w - 44, 16, 1), { size: 16, weight: 600, color: 'lam' });

    const taskStep = (bodyHeight - 58) / useCases.length;
    const taskY = (i) => top + 50 + taskStep * (i + 0.5);
    const actorStep = bodyHeight / actors.length;
    const actorY = (i) => top + actorStep * (i + 0.5);
    const taskX = frame.x + 70;
    links.forEach((list, i) =>
      list.forEach((a) => b.path(`M190 ${actorY(a) - 14}C300 ${actorY(a) - 14} 330 ${taskY(i)} ${taskX} ${taskY(i)}`, { stroke: colorAt(a), width: 2.5 }))
    );
    actors.forEach((name, i) => {
      const active = links.some((list) => list.includes(i));
      b.person(146, actorY(i) - 50, active ? colorAt(i) : 'net');
      b.label(146, actorY(i) + 40, name, { maxWidth: 216, maxLines: 2, weight: 600, color: active ? 'muc' : 'phu' });
    });
    useCases.forEach((u, i) => {
      const rx = (frame.w - 100) / 2;
      b.ellipse(taskX + rx, taskY(i), rx, 30, { fill: 'trang', stroke: 'luc' });
      b.label(taskX + rx, taskY(i), toText(u.name), { maxWidth: rx * 1.6, maxLines: 2, weight: 600 });
    });
    return b.build(noteHidden(b, top + bodyHeight, hidden, 'việc'));
  }
}

export class JourneyIllustrator extends BaseIllustrator {
  constructor() {
    super('tung-buoc', 'Từng bước sử dụng');
  }

  canDraw(doc) {
    return doc.useCases.some((u) => splitFlow(u.mainFlow).length > 0);
  }

  draw(doc) {
    const b = new SceneBuilder(this.id, this.title, 'Khi dùng một chức năng, người dùng và hệ thống lần lượt làm gì.');
    const { shown, hidden } = limit(doc.useCases.filter((u) => splitFlow(u.mainFlow).length), 6);
    let y = b.top + 8;
    // Mỗi người dùng giữ một màu như ở các hình khác.
    const actors = toTextList(doc.actors);
    for (const u of shown) {
      y = this._drawJourney(b, y, u, colorAt(Math.max(0, actors.indexOf(toText(u.actor))))) + 18;
    }
    return b.build(noteHidden(b, y - 18, hidden, 'chức năng'));
  }

  _drawJourney(b, y, useCase, color) {
    const rows = inRows(splitFlow(useCase.mainFlow), 3);
    const left = 262;
    const gap = 30;
    const w = (WIDTH - MARGIN - 18 - left - gap * 2) / 3;
    const rowHeight = 118;
    const height = rows.length * rowHeight + 32 + (rows.length - 1) * 8;
    b.box(MARGIN, y, CONTENT, height);
    b.person(MARGIN + 100, y + height / 2 - 70, color);
    b.label(MARGIN + 100, y + height / 2 + 24, toText(useCase.name), { maxWidth: 176, maxLines: 2, weight: 600 });
    b.label(MARGIN + 100, y + height / 2 + 58, toText(useCase.actor), { maxWidth: 176, maxLines: 1, size: 14, color: 'phu' });
    rows.forEach((row, r) =>
      row.forEach((text, i) => {
        const x = left + i * (w + gap);
        const top = y + 16 + r * (rowHeight + 8);
        if (i) b.arrow(x - gap + 4, top + rowHeight / 2, x - 4, top + rowHeight / 2);
        b.box(x, top, w, rowHeight, { fill: 'suongNhat', stroke: null });
        b.circle(x + 22, top + 22, 13, { fill: color });
        b.label(x + 22, top + 22, String(r * 3 + i + 1), { maxWidth: 26, size: 14, weight: 600, color: 'trang' });
        b.text(x + 14, top + 54, wrapText(text, w - 26, 14, 3), { size: 14 });
      })
    );
    return y + height;
  }
}

export class DataPathIllustrator extends BaseIllustrator {
  constructor() {
    super('ben-trong', 'Bên trong hệ thống');
  }

  canDraw(doc) {
    return Boolean(doc.architectureChoice);
  }

  draw(doc) {
    const b = new SceneBuilder(this.id, this.title, 'Một thao tác đi từ người dùng đến nơi lưu dữ liệu rồi quay lại như thế nào.');
    const top = b.top + 8;
    const w = 192;
    const gap = 40;
    const h = 216;
    const screens = toTextList(doc.uiScreens);
    const columns = [
      { icon: 'users', name: 'Người dùng', plain: 'Bấm chọn hoặc nhập thông tin', detail: toTextList(doc.actors).join(', '), tone: 'suong' },
      { icon: 'screen', name: 'Màn hình', plain: 'Hiển thị và nhận thao tác', detail: screens.length ? `${screens.length} màn hình trong đặc tả` : '', tone: 'suong' },
      { icon: 'gear', name: 'Phần xử lý', plain: 'Kiểm tra quyền và quy tắc', detail: toText(doc.architectureChoice), tone: 'luc' },
      { icon: 'database', name: 'Kho dữ liệu', plain: 'Lưu lại để dùng về sau', detail: toText(doc.dataStorageChoice), tone: 'lam' },
    ];
    columns.forEach(({ icon, name, plain, detail, tone }, i) => {
      const x = MARGIN + i * (w + gap);
      b.box(x, top, w, h, { fill: `${tone}Nhat`, stroke: tone });
      b.icon(icon, x + w / 2 - 23, top + 18, 46, tone);
      b.label(x + w / 2, top + 84, name, { maxWidth: w - 20, size: 18, weight: 600, color: tone });
      b.label(x + w / 2, top + 119, plain, { maxWidth: w - 24, maxLines: 2, size: 14 });
      if (detail) b.label(x + w / 2, top + 175, detail, { maxWidth: w - 24, maxLines: 3, size: 13, color: 'phu' });
      if (i) {
        b.arrow(x - gap + 5, top + h / 2 - 12, x - 5, top + h / 2 - 12);
        b.arrow(x - 5, top + h / 2 + 12, x - gap + 5, top + h / 2 + 12, { dashed: true });
      }
    });
    let y = top + h + 34;
    b.text(MARGIN, y, ['Nét liền là yêu cầu gửi đi, nét đứt là kết quả trả về.'], { size: 14, color: 'phu' });
    if (doc.architectureRationale) {
      const lines = wrapText(`Vì sao chọn cách này: ${toText(doc.architectureRationale)}`, CONTENT, 15, 3);
      b.text(MARGIN, y + 28, lines);
      y += 28 + (lines.length - 1) * 21;
    }
    return b.build(y);
  }
}

const RISK_COLORS = Object.freeze({ [RiskLevel.HIGH]: 'son', [RiskLevel.MEDIUM]: 'vang', [RiskLevel.LOW]: 'luc' });

export class RiskMatrixIllustrator extends BaseIllustrator {
  constructor() {
    super('rui-ro', 'Bản đồ rủi ro');
  }

  canDraw(doc) {
    return doc.risks.length > 0;
  }

  draw(doc) {
    const b = new SceneBuilder(this.id, this.title, 'Càng lên cao càng dễ xảy ra, càng sang phải càng thiệt hại nặng. Ô đỏ cần xử lý trước.');
    const { shown, hidden } = limit(doc.risks, 8);
    const scale = ['Thấp', 'Trung bình', 'Cao'];
    const left = MARGIN + 104;
    const top = b.top + 8;
    const w = 108;
    const h = 96;
    for (let probability = 3; probability >= 1; probability -= 1) {
      const y = top + (3 - probability) * h;
      b.label(MARGIN + 50, y + h / 2, scale[probability - 1], { maxWidth: 94, size: 14, weight: 600 });
      for (let impact = 1; impact <= 3; impact += 1) {
        const x = left + (impact - 1) * w;
        const tone = RISK_COLORS[new Risk({ probability, impact }).level];
        b.box(x + 2, y + 2, w - 4, h - 4, { fill: `${tone}Nhat`, stroke: tone, radius: 6 });
        const numbers = shown.flatMap((r, i) => (r.probability === probability && r.impact === impact ? [i] : []));
        numbers.forEach((n, k) => {
          const cx = x + 24 + (k % 3) * 30;
          const cy = y + 18 + Math.floor(k / 3) * 29;
          b.circle(cx, cy, 13, { fill: 'lam' });
          b.label(cx, cy, String(n + 1), { maxWidth: 24, size: 13, weight: 600, color: 'trang' });
        });
      }
    }
    const gridBottom = top + 3 * h;
    scale.forEach((name, i) => b.label(left + w * (i + 0.5), gridBottom + 16, name, { maxWidth: w, size: 14, weight: 600 }));
    b.label(left + w * 1.5, gridBottom + 42, 'Mức ảnh hưởng khi xảy ra', { maxWidth: w * 3, size: 14, color: 'phu' });
    b.label(MARGIN + 50, gridBottom + 24, 'Khả năng xảy ra', { maxWidth: 96, size: 14, maxLines: 2, color: 'phu' });

    const listX = left + 3 * w + 28;
    const listWidth = WIDTH - MARGIN - listX;
    let y = top;
    shown.forEach((risk, i) => {
      const lines = wrapText(risk.title, listWidth - 38, 14, 2);
      b.circle(listX + 13, y + 14, 13, { fill: 'lam' });
      b.label(listX + 13, y + 14, String(i + 1), { maxWidth: 24, size: 13, weight: 600, color: 'trang' });
      b.text(listX + 36, y + 19, lines, { size: 14 });
      y += Math.max(36, lines.length * 20 + 14);
    });
    return b.build(noteHidden(b, Math.max(gridBottom + 54, y), hidden, 'rủi ro'));
  }
}

/** Registry: thêm một loại hình mới chỉ cần đăng ký thêm một IIllustrator. */
export class IllustrationRegistry {
  constructor(illustrators = null) {
    this._illustrators = illustrators || [
      new OverviewIllustrator(),
      new RoleTaskIllustrator(),
      new RuleFlowIllustrator(),
      new JourneyIllustrator(),
      new ScreenSketchIllustrator(),
      new DataPathIllustrator(),
      new RiskMatrixIllustrator(),
    ];
  }

  /** Vẽ mọi hình mà bản đặc tả đã đủ dữ liệu. */
  drawAll(document) {
    return this._illustrators.filter((i) => i.canDraw(document)).map((i) => i.draw(document));
  }
}

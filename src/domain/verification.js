import { Risk, TestCase } from './entities.js';

/** Các phép kiểm tra tính được bằng mã, nên không phụ thuộc AI trả lời đúng hay sai. */

export const numbered = (prefix, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`;

const nfrIds = (doc) => doc.nonFunctionalRequirements.map((_, i) => numbered('NFR', i));

/** Mọi mã yêu cầu mà rủi ro và test case được phép dẫn tới. */
export function requirementIds(doc) {
  return new Set([...doc.businessRules.map((r) => r.id), ...doc.useCases.map((u) => u.id), ...nfrIds(doc)]);
}

/** Đánh số lại, bỏ mã yêu cầu không có thật và xếp rủi ro nặng lên trước. */
export function buildRisks(doc, items) {
  const known = requirementIds(doc);
  return items
    .map((item) => new Risk(item))
    .filter((r) => r.title)
    .sort((a, b) => b.score - a.score)
    .map((r, i) => Object.assign(r, { id: numbered('RR', i), refs: r.refs.filter((ref) => known.has(ref)) }));
}

export function buildTestCases(doc, items) {
  const known = requirementIds(doc);
  return items
    .map((item) => new TestCase(item))
    .filter((t) => t.title && t.expected)
    .map((t, i) => Object.assign(t, { id: numbered('TC', i), refs: t.refs.filter((ref) => known.has(ref)) }));
}

/** Mỗi yêu cầu kèm các test case kiểm nó. */
export function traceMatrix(doc) {
  const row = (kind, id, name) => ({ kind, id, name, tests: doc.testCases.filter((t) => t.refs.includes(id)).map((t) => t.id) });
  return [...doc.businessRules.map((r) => row('Quy tắc', r.id, r.title)), ...doc.useCases.map((u) => row('Use Case', u.id, u.name))];
}

/** Tách "1. ... 2. ..." thành từng bước. */
export const flowSteps = (flow) =>
  String(flow || '')
    .split(/(?:^|\s)\d+[.)]\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Quy tắc hoặc Use Case nào chưa có test case thì thêm một khung, để không yêu cầu nào bị bỏ sót. */
export function coverGaps(doc) {
  const add = (fields) => doc.testCases.push(new TestCase({ ...fields, id: numbered('TC', doc.testCases.length), derived: true }));
  const covered = (id) => doc.testCases.some((t) => t.refs.includes(id));
  for (const rule of doc.businessRules.filter((r) => !covered(r.id))) {
    add({
      title: `Vi phạm quy tắc: ${rule.title}`,
      type: 'Ngoại lệ',
      priority: 'HIGH',
      refs: [rule.id],
      data: 'Cần điền giá trị cụ thể trái với quy tắc',
      steps: ['Đăng nhập bằng vai trò chịu quy tắc', `Thực hiện thao tác trái với quy tắc "${rule.statement}"`, 'Mở lại bản ghi để đối chiếu'],
      expected: rule.violation || 'Hệ thống từ chối, nêu quy tắc bị vi phạm và dữ liệu giữ nguyên.',
    });
  }
  for (const useCase of doc.useCases.filter((u) => !covered(u.id))) {
    add({
      title: `${useCase.name}: đi hết luồng chính`,
      type: 'Chức năng',
      priority: 'HIGH',
      refs: [useCase.id],
      precondition: useCase.preconditions.join(' '),
      data: 'Cần điền dữ liệu hợp lệ cụ thể',
      steps: flowSteps(useCase.mainFlow),
      expected: useCase.postconditions.join(' ') || useCase.acceptanceCriteria[0] || 'Luồng chính hoàn tất, dữ liệu được lưu đúng.',
    });
  }
}

/** Khối phụ thuộc vào khối không tồn tại, hoặc các khối phụ thuộc vòng tròn vào nhau. */
export function dependencyProblems(components) {
  const byName = new Map(components.map((c) => [c.name, c]));
  const missing = components.flatMap((c) => c.dependsOn.filter((d) => !byName.has(d)).map((d) => ({ from: c.name, to: d })));
  const state = new Map();
  const visit = (name, path) => {
    if (state.get(name) === 'done') return null;
    if (state.get(name) === 'open') return [...path.slice(path.indexOf(name)), name];
    state.set(name, 'open');
    for (const next of byName.get(name)?.dependsOn || []) {
      const cycle = byName.has(next) && visit(next, [...path, name]);
      if (cycle) return cycle;
    }
    state.set(name, 'done');
    return null;
  };
  let cycle = null;
  for (const c of components) cycle = cycle || visit(c.name, []);
  return { missing, cycle };
}

const APPROVER = /(ban giám hiệu|hiệu trưởng|giáo vụ|quản trị viên|cấp quản lý|quản lý|chủ cửa hàng|trưởng [\p{L}]+)\s+(?:phê\s+)?duyệt/iu;
const APPROVER_ALIASES = [
  [/quản trị viên|quản lý|chủ cửa hàng|trưởng/i, /quản trị|admin|quản lý|chủ|trưởng|giám đốc|ban giám hiệu/i],
  [/ban giám hiệu|hiệu trưởng/i, /ban giám hiệu|hiệu trưởng/i],
  [/giáo vụ/i, /giáo vụ/i],
];

/** Quy tắc giao việc duyệt cho một vai trò không có trong danh sách tác nhân, nên không ai thực hiện được. */
export function rulesWithoutApprover(doc) {
  return doc.businessRules.flatMap((rule) => {
    const role = APPROVER.exec(rule.statement)?.[1];
    if (!role) return [];
    const [, accepted] = APPROVER_ALIASES.find(([name]) => name.test(role));
    return doc.actors.some((a) => accepted.test(a)) ? [] : [{ rule, role }];
  });
}

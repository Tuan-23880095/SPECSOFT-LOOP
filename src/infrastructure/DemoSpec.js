import { numbered } from '../domain/verification.js';
import { blueprintFor } from './DemoBlueprints.js';
import { actorFor } from './DemoKnowledge.js';

/** Ghép khuôn nghiệp vụ của các chức năng đã chọn thành từng phần của bản đặc tả, cho Demo Mode. */

const APPROVER = /ban giám hiệu|quản trị|admin|quản lý|chủ|giám đốc|trưởng/i;
const REPORTS = /báo cáo|thống kê|bảng điều khiển/i;

function readDocument(document = {}) {
  const actors = document.actors?.length ? document.actors : ['Người dùng'];
  const features = document.features?.length ? document.features : ['Chức năng cốt lõi'];
  const approver = actors.find((a) => APPROVER.test(a)) || 'quản trị viên';
  return { actors, features, approver, blueprints: features.map((f) => blueprintFor(f, { actor: actorFor(f, actors), approver })) };
}

/** Phạm vi của quy tắc không gắn với riêng chức năng nào. */
const EVERYWHERE = 'Mọi chức năng có sửa dữ liệu';

const uniqueBy = (items, key) => [...new Map(items.map((x) => [key(x), x])).values()];
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Quy tắc khách vừa chốt ở bước 4, viết lại cho đủ ai làm, khi nào và điều gì xảy ra nếu làm sai. */
function decidedRule(chosen, isSchool, { approver, actors, features }) {
  const appliesTo = (isSchool && features.find((f) => /quản lý điểm/i.test(f))) || EVERYWHERE;
  const title = isSchool ? 'Quy tắc chỉnh sửa điểm sau công bố' : 'Quy tắc kiểm soát chỉnh sửa dữ liệu';
  const what = isSchool ? 'điểm đã công bố' : 'dữ liệu đã xác nhận';
  if (/phê duyệt/i.test(chosen)) {
    const role = isSchool ? 'ban giám hiệu' : actors.some((a) => APPROVER.test(a)) ? approver : 'cấp quản lý';
    return {
      title,
      appliesTo,
      statement: isSchool
        ? 'Giáo viên phải gửi yêu cầu và được ban giám hiệu phê duyệt trước khi sửa điểm.'
        : `Người dùng phải gửi yêu cầu nêu lý do và được ${role} phê duyệt trước khi sửa ${what}.`,
      exception: `Yêu cầu quá 3 ngày làm việc chưa được xử lý thì hệ thống nhắc ${role}, không tự duyệt.`,
      violation: `Hệ thống không đổi ${what}, trả lỗi 403 và ghi nhật ký.`,
    };
  }
  if (/không được sửa/i.test(chosen)) {
    return {
      title,
      appliesTo,
      statement: isSchool ? 'Hệ thống khóa quyền chỉnh sửa điểm ngay sau khi kết quả học tập được công bố.' : 'Dữ liệu đã xác nhận không được sửa trực tiếp; muốn điều chỉnh phải tạo bản ghi mới dẫn về bản gốc.',
      exception: `Nhập nhầm thì tạo bản ghi điều chỉnh mới có lý do; ${what} ban đầu vẫn được giữ.`,
      violation: `Hệ thống không đổi ${what}, trả lỗi 403 và ghi nhật ký.`,
    };
  }
  return { title, appliesTo, statement: chosen, exception: '', violation: 'Mỗi lần sửa đều được ghi giá trị cũ, giá trị mới và người sửa vào nhật ký.' };
}

export function demoRules({ chosen, document }, isSchool) {
  const context = readDocument(document);
  const perFeature = context.blueprints.flatMap((b) => b.rules.map(({ test, ...rule }) => rule));
  return { rules: [decidedRule(chosen, isSchool, context), ...uniqueBy(perFeature, (r) => r.title)] };
}

const STYLES = [
  {
    match: /clean|hexagonal|ports/i,
    reason: 'quy tắc nghiệp vụ nằm riêng, kiểm thử được mà không cần mở cơ sở dữ liệu hay giao diện',
    cost: 'Clean Architecture: nhiều lớp trung gian, khởi đầu chậm hơn so với lượng chức năng hiện tại.',
    components: (list) => [
      { name: 'Miền nghiệp vụ', responsibility: `Giữ thực thể và quy tắc của ${list.map((b) => b.feature).join(', ')}; không biết đến web hay SQL.`, dependsOn: [] },
      { name: 'Tầng ca sử dụng', responsibility: 'Mỗi Use Case một lớp điều phối; khai báo giao diện kho dữ liệu mà lớp đó cần.', dependsOn: ['Miền nghiệp vụ'] },
      { name: 'Bộ chuyển API', responsibility: 'Nhận yêu cầu HTTP, xác thực, đổi dữ liệu vào và ra, đổi lỗi nghiệp vụ thành mã HTTP.', dependsOn: ['Tầng ca sử dụng'] },
      { name: 'Kho dữ liệu SQL', responsibility: 'Cài đặt giao diện kho dữ liệu, quản lý giao dịch và nhật ký kiểm toán.', dependsOn: ['Tầng ca sử dụng', 'Miền nghiệp vụ'] },
      { name: 'Giao diện web', responsibility: 'Hiển thị và kiểm tra sơ bộ; mọi quyết định cuối nằm ở máy chủ.', dependsOn: ['Bộ chuyển API'] },
    ],
  },
  {
    match: /layered|phân tầng|nhiều tầng|n-tier/i,
    reason: 'cách chia tầng quen thuộc, dễ phân công cho một nhóm nhỏ',
    cost: 'Layered Architecture: nghiệp vụ của các chức năng dễ trộn vào nhau trong cùng một tầng khi hệ thống lớn lên.',
    components: (list) => [
      { name: 'Tầng giao diện', responsibility: 'Màn hình và API; nhận thao tác, hiện kết quả và lỗi.', dependsOn: ['Tầng nghiệp vụ'] },
      { name: 'Tầng nghiệp vụ', responsibility: `Dịch vụ cho ${list.map((b) => b.feature).join(', ')}; kiểm tra quyền, quy tắc và mở giao dịch.`, dependsOn: ['Tầng truy cập dữ liệu'] },
      { name: 'Tầng truy cập dữ liệu', responsibility: 'Câu lệnh SQL, ràng buộc duy nhất, nhật ký kiểm toán.', dependsOn: [] },
    ],
  },
  {
    match: /./,
    reason: 'triển khai một khối nên vận hành đơn giản, mà mỗi chức năng vẫn là một mô-đun có ranh giới riêng',
    cost: 'Modular Monolith: cần kiểm soát để các mô-đun không gọi thẳng vào bảng dữ liệu của nhau.',
    components: (list) => {
      const nameOf = (b) => `Mô-đun ${b.feature}`;
      // Đăng nhập, phân quyền đã nằm trong mô-đun Tài khoản dùng chung.
      const modules = list.filter((b) => b.entities.length);
      return [
        { name: 'Giao diện web', responsibility: 'Hiển thị và kiểm tra sơ bộ; mọi quyết định cuối nằm ở máy chủ.', dependsOn: [...modules.map(nameOf), 'Mô-đun Tài khoản'] },
        ...modules.map((b) => ({
          name: nameOf(b),
          responsibility: `Giữ quy tắc và bảng ${b.entities.map((e) => e.name).join(', ')}; mô-đun khác chỉ gọi qua hàm công khai.`,
          dependsOn: [...modules.filter((o) => o !== b && b.usesPattern?.test(o.feature)).map(nameOf), 'Mô-đun Tài khoản', 'Nền dữ liệu'],
        })),
        { name: 'Mô-đun Tài khoản', responsibility: 'Đăng nhập, vai trò và kiểm tra quyền cho từng yêu cầu.', dependsOn: ['Nền dữ liệu'] },
        { name: 'Nền dữ liệu', responsibility: 'Kết nối SQL, giao dịch, nhật ký kiểm toán, sao lưu.', dependsOn: [] },
      ];
    },
  },
];

const BASE_ENTITIES = [
  { name: 'NguoiDung', fields: ['id', 'ten_dang_nhap (duy nhất)', 'mat_khau_bam', 'ho_ten', 'trang_thai'], relations: ['một NguoiDung có một hoặc nhiều vai trò'] },
  { name: 'NhatKyKiemToan', fields: ['id', 'nguoi_dung_id', 'hanh_dong', 'doi_tuong', 'gia_tri_cu', 'gia_tri_moi', 'thoi_diem'], relations: ['chỉ thêm, không sửa, không xóa'] },
];

const isMultiTenant = (scope) => /nhiều (trường|tổ chức|chi nhánh)|saas|multi-tenant|liên trường/i.test(scope);
const isSmall = (scope) => /nhỏ|mvp|cá nhân|lớp học/i.test(scope);

export function demoArchitecture({ chosen, document }) {
  const { features, actors, blueprints } = readDocument(document);
  const scope = document?.scope || '';
  const multi = isMultiTenant(scope);
  const [name, ...storage] = chosen.split('+').map((s) => s.trim());
  const style = STYLES.find((s) => s.match.test(name));
  const reports = blueprints.filter((b) => REPORTS.test(b.feature));
  const main = blueprints.find((b) => !reports.includes(b)) || blueprints[0];
  const declared = [...blueprints.flatMap((b) => b.entities), ...BASE_ENTITIES];
  // Hai chức năng cùng khai báo một bảng thì giữ bản nhiều cột hơn.
  const widest = (name) => declared.filter((e) => e.name === name).reduce((a, b) => (b.fields.length > a.fields.length ? b : a));
  const entities = uniqueBy(declared, (e) => e.name).map((e) => widest(e.name));
  const [firstRule] = main.rules;
  return {
    architectureChoice: name,
    architectureRationale: `Phạm vi "${scope || 'chưa chốt'}" có ${features.length} chức năng và ${actors.length} vai trò, chưa cần tách thành nhiều dịch vụ. Chọn ${name} vì ${style.reason}.`,
    dataStorageChoice: storage.join(' + ') || 'SQL (CSDL quan hệ)',
    components: style.components(blueprints),
    entities: multi ? entities.map((e) => ({ ...e, fields: ['to_chuc_id', ...e.fields] })) : entities,
    dataFlow: [
      `${main.actor} thao tác "${main.feature}" trên giao diện, giao diện gửi yêu cầu kèm phiên đăng nhập.`,
      'Máy chủ xác thực phiên, rồi kiểm tra vai trò và phạm vi dữ liệu được phép.',
      `Phần nghiệp vụ kiểm tra quy tắc, ví dụ "${firstRule.title}": ${lowerFirst(firstRule.statement)}`,
      'Dữ liệu và nhật ký kiểm toán được ghi trong cùng một giao dịch; một phần hỏng thì hoàn tác tất cả.',
      'Máy chủ trả kết quả, hoặc mã lỗi kèm lời giải thích để người dùng sửa.',
    ],
    deployment: [
      isSmall(scope) ? 'Một máy chủ web và một file SQLite hoặc một PostgreSQL trên cùng máy.' : 'Một máy chủ web và một máy chủ PostgreSQL riêng; có môi trường thử nghiệm tách khỏi bản thật.',
      'Chỉ mở cổng HTTPS; mật khẩu và khóa nằm trong biến môi trường, không nằm trong mã nguồn.',
      'Sao lưu mỗi đêm, giữ 30 bản, mỗi tháng thử khôi phục một lần.',
      ...(multi ? ['Mọi truy vấn lọc theo to_chuc_id để tổ chức này không đọc được dữ liệu của tổ chức khác.'] : []),
    ],
    alternatives: [
      ...STYLES.filter((s) => s !== style).map((s) => {
        const [option, reason] = s.cost.split(': ');
        return { option, reason };
      }),
      { option: 'Microservices', reason: `phải vận hành nhiều dịch vụ và xử lý giao dịch phân tán, trong khi mới có ${features.length} chức năng.` },
    ],
  };
}

export function demoSpecification({ chosen = '', document }) {
  const { blueprints } = readDocument(document);
  const rules = document?.businessRules || [];
  const businessOnly = /trọng tâm use case/i.test(chosen);
  const technicalOnly = /trọng tâm api/i.test(chosen);
  const hasLogin = blueprints.some((b) => !b.entities.length);
  return {
    useCases: blueprints.map(({ feature, actor, useCase, entities }, i) => ({
      id: numbered('UC', i),
      name: feature,
      actor,
      trigger: `${actor} mở "${feature}"`,
      preconditions: useCase.pre,
      mainFlow: useCase.flow.map((step, n) => `${n + 1}. ${step}.`).join(' '),
      exceptionFlows: useCase.exceptions,
      postconditions: useCase.post,
      acceptanceCriteria: useCase.ac,
      ruleIds: rules.filter((r) => r.appliesTo === feature || (r.appliesTo === EVERYWHERE && entities.length && !REPORTS.test(feature))).map((r) => r.id),
    })),
    apiEndpoints: businessOnly ? [] : ['POST /api/v1/auth/login — Đăng nhập và mở phiên', ...new Set(blueprints.flatMap((b) => b.apis))],
    uiScreens: technicalOnly ? [] : [...(hasLogin ? [] : ['Đăng nhập']), ...new Set(blueprints.flatMap((b) => b.screens))].map((s) => `Màn hình ${s}`),
    nonFunctionalRequirements: [
      'Bảo mật: mọi yêu cầu được xác thực và phân quyền theo vai trò (RBAC) ở máy chủ; mật khẩu được băm bằng Argon2 hoặc bcrypt.',
      `Hiệu năng: 95% yêu cầu tra cứu trả lời dưới 500 ms với ${isSmall(document?.scope || '') ? 20 : 200} người dùng cùng lúc.`,
      'Khả năng kiểm toán: mọi thao tác thay đổi dữ liệu quan trọng có nhật ký gồm người làm, thời điểm, giá trị cũ và mới (Audit Log).',
      'Khả năng khôi phục: mất tối đa 24 giờ dữ liệu, hoạt động lại trong 4 giờ kể từ khi có sự cố.',
      ...(document?.clarifications || []).map((c) => `${c.label}: ${c.text}.`),
      ...(document?.customerNeeds || [])
        .filter((n) => n.dimension === 'device')
        .map((n) => `Thiết bị: giao diện ưu tiên dùng ${n.text.toLowerCase()}${n.confirmed ? '.' : ' (giả định, cần khách xác nhận).'}`),
    ],
  };
}

const refsOf = (document, feature) => [
  ...(document.useCases || []).filter((u) => u.name === feature).map((u) => u.id),
  ...(document.businessRules || []).filter((r) => r.appliesTo === feature).map((r) => r.id),
];
const nfrRefs = (document, pattern) => (document.nonFunctionalRequirements || []).flatMap((n, i) => (pattern.test(n) ? [numbered('NFR', i)] : []));

export function demoRisks({ document = {} }) {
  const { blueprints, approver } = readDocument(document);
  const [decided] = document.businessRules || [];
  const guesses = (document.customerNeeds || []).filter((n) => !n.confirmed);
  const scope = document.scope || '';
  return {
    risks: [
      ...blueprints.map((b) => ({ ...b.risk, owner: b.risk.category === 'Bảo mật' ? approver : b.actor, refs: refsOf(document, b.feature) })),
      ...(/bất cứ lúc nào|tự do/i.test(decided?.statement || '')
        ? [{ title: 'Dữ liệu đã chốt bị sửa mà không ai kiểm soát', category: 'Nghiệp vụ', probability: 3, impact: 3, mitigation: 'Đổi sang sửa có người duyệt, hoặc ít nhất lưu giá trị cũ và báo cho người liên quan.', contingency: 'Khôi phục từ nhật ký kiểm toán.', owner: approver, refs: [decided.id] }]
        : []),
      ...(guesses.length
        ? [{ title: `Làm sai ý khách vì còn ${guesses.length} điều mới là dự đoán: ${guesses.map((n) => lowerFirst(n.label)).join(', ')}`, category: 'Dự án', probability: 2, impact: 3, mitigation: 'Hỏi khách xác nhận từng điều trước khi lập trình.', contingency: 'Tách phần bị ảnh hưởng thành thay đổi riêng, ước lượng lại thời gian.', owner: 'Người phân tích yêu cầu', refs: [] }]
        : []),
      ...(isMultiTenant(scope)
        ? [{ title: 'Tổ chức này đọc được dữ liệu của tổ chức khác', category: 'Bảo mật', probability: 2, impact: 3, mitigation: 'Bắt buộc lọc theo to_chuc_id ở tầng dữ liệu và có test chéo hai tổ chức.', contingency: 'Tạm dừng truy cập, rà nhật ký và báo cho tổ chức bị ảnh hưởng.', owner: 'Nhóm phát triển', refs: nfrRefs(document, /bảo mật/i) }]
        : []),
      { title: 'Mất dữ liệu do hỏng máy chủ hoặc thao tác nhầm', category: 'Kỹ thuật', probability: 1, impact: 3, mitigation: 'Sao lưu mỗi đêm ra nơi khác và thử khôi phục hằng tháng.', contingency: 'Khôi phục bản gần nhất trong 4 giờ, nhập bù phần thiếu.', owner: 'Người vận hành', refs: nfrRefs(document, /khôi phục/i) },
      { title: 'Người dùng quay lại sổ sách hoặc bảng tính cũ', category: 'Dự án', probability: 2, impact: 2, mitigation: 'Cho dùng thử với một nhóm nhỏ hai tuần, sửa những thao tác chậm nhất trước.', contingency: 'Chạy song song có thời hạn và hỗ trợ tại chỗ.', owner: 'Người quản lý dự án', refs: [] },
    ],
  };
}

/** Test của quy tắc khách chốt ở bước 4. */
function decidedRuleTest(rule, outsider) {
  const locked = /phê duyệt|không được sửa|khóa/i.test(rule.statement);
  return {
    title: rule.title,
    type: 'Quy tắc nghiệp vụ',
    priority: 'HIGH',
    refs: [rule.id],
    precondition: 'Có một bản ghi đã công bố hoặc đã xác nhận.',
    data: `Bản ghi giá trị 7, muốn đổi thành 9; người sửa là ${outsider}`,
    steps: locked
      ? ['Mở bản ghi và thử sửa thẳng', /phê duyệt/i.test(rule.statement) ? 'Gửi yêu cầu sửa kèm lý do, người duyệt đồng ý' : 'Tạo bản ghi điều chỉnh kèm lý do', 'Xem lại bản ghi và nhật ký']
      : ['Mở bản ghi, sửa 7 thành 9 và lưu', 'Xem nhật ký'],
    expected: locked
      ? `Lần sửa thẳng bị từ chối, giá trị vẫn là 7. ${/phê duyệt/i.test(rule.statement) ? 'Sau khi được duyệt, giá trị là 9' : 'Bản ghi gốc giữ 7, bản điều chỉnh ghi 9'} và nhật ký có đủ lý do.`
      : 'Giá trị là 9, nhật ký giữ giá trị cũ 7 cùng người sửa.',
  };
}

export function demoTestCases({ document = {} }) {
  const { blueprints, actors } = readDocument(document);
  const rules = document.businessRules || [];
  const useCases = document.useCases || [];
  const [decided] = rules;
  const perFeature = blueprints.flatMap((b) => {
    const useCase = useCases.find((u) => u.name === b.feature);
    const known = b.rules.flatMap((r) => {
      const rule = rules.find((x) => x.title === r.title);
      return rule ? [{ title: r.title, type: r.test.type, priority: 'HIGH', refs: [rule.id, ...(useCase?.ruleIds?.includes(rule.id) ? [useCase.id] : [])], precondition: b.useCase.pre[0], ...r.test }] : [];
    });
    if (!useCase) return known;
    const [given, when, then] = (/^Given (.*), When (.*), Then (.*)$/.exec(b.useCase.ac[0]) || []).slice(1);
    return [
      { title: `${b.feature}: đi hết luồng chính`, type: 'Chức năng', priority: 'HIGH', refs: [useCase.id], precondition: b.useCase.pre.join(' '), data: `${given.charAt(0).toUpperCase()}${given.slice(1)}; ${when}`, steps: [...b.useCase.flow.filter((s) => !/^Hệ thống/.test(s)), 'Mở lại để đối chiếu dữ liệu đã lưu'], expected: `${then.charAt(0).toUpperCase()}${then.slice(1)} ${b.useCase.post[0]}` },
      ...known,
    ];
  });
  const first = useCases[0];
  const outsider = actors.filter((a) => first && !first.actor.includes(a) && !APPROVER.test(a)).at(-1);
  const general = [
    first && {
      title: `${first.name}: sai quyền thì bị chặn`,
      type: 'Phân quyền',
      priority: 'HIGH',
      refs: [first.id, ...nfrRefs(document, /bảo mật/i)],
      precondition: `Có tài khoản ${outsider ? `vai trò ${outsider}` : 'đã bị thu hồi quyền'}.`,
      data: 'Địa chỉ API ghi dữ liệu của chức năng, gửi thẳng không qua giao diện',
      steps: [`Đăng nhập bằng tài khoản ${outsider || 'đã bị thu hồi quyền'}`, 'Gửi thẳng yêu cầu ghi dữ liệu', 'Gửi lại khi không có phiên đăng nhập'],
      expected: 'Lần đầu trả 403, lần sau trả 401; dữ liệu không đổi và nhật ký ghi cả hai lần.',
    },
    { title: 'Tốc độ tra cứu khi nhiều người dùng', type: 'Hiệu năng', priority: 'MEDIUM', refs: nfrRefs(document, /hiệu năng/i), precondition: 'Môi trường thử có 10.000 bản ghi mẫu.', data: 'Số người dùng cùng lúc theo yêu cầu hiệu năng, chạy 5 phút', steps: ['Chạy công cụ tạo tải vào API tra cứu', 'Đọc mốc 95% của thời gian trả lời'], expected: 'Mốc 95% dưới 500 ms và không có lỗi 5xx.' },
    { title: 'Khôi phục từ bản sao lưu', type: 'Khôi phục', priority: 'MEDIUM', refs: nfrRefs(document, /khôi phục/i), precondition: 'Có bản sao lưu đêm trước.', data: 'Bản sao lưu gần nhất và số bản ghi lúc sao lưu', steps: ['Dựng máy chủ trống', 'Khôi phục bản sao lưu', 'So số bản ghi từng bảng'], expected: 'Hoàn tất dưới 4 giờ, số bản ghi khớp hoàn toàn.' },
  ].filter(Boolean);
  // Demo có thể đang thay cho AI thật, khi đó quy tắc đầu không phải do Demo viết.
  const isDemoRule = decided && /^Quy tắc (chỉnh sửa điểm sau công bố|kiểm soát chỉnh sửa dữ liệu)$/.test(decided.title);
  return { testCases: [...(isDemoRule ? [decidedRuleTest(decided, actorFor(/điểm/.test(decided.title) ? 'Quản lý điểm' : 'Nhập liệu', actors))] : []), ...perFeature, ...general] };
}

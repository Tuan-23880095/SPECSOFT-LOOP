import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../src/application/EventBus.js';
import { ArchitectureJudge, FeasibilityJudge, JudgeRegistry, RequirementJudge, SecurityJudge, TestingJudge } from '../../src/application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../../src/application/SpecLoopOrchestrator.js';
import { StepFactory } from '../../src/application/steps/StepHandlers.js';
import { SpecDocument, UserAnswer } from '../../src/domain/entities.js';
import { dependencyProblems, requirementIds, traceMatrix } from '../../src/domain/verification.js';
import { splitActors, titleFor } from '../../src/infrastructure/DemoKnowledge.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../../src/infrastructure/MarkdownExporter.js';
import { InMemorySpecRepository } from '../../src/infrastructure/Repositories.js';

const llm = new DemoRuleBasedProvider();

/** Chạy 6 bước Demo với các lựa chọn cho trước; `custom` thay cho phương án D ở bước tương ứng. */
async function build(idea, keys, custom = {}) {
  const orchestrator = new SpecLoopOrchestrator({
    repository: new InMemorySpecRepository(),
    llmProvider: llm,
    stepFactory: new StepFactory(),
    judgeRegistry: new JudgeRegistry(),
    eventBus: new EventBus(),
    exporter: new MarkdownExporter(),
  });
  const { session } = await orchestrator.startSession(idea);
  let result;
  for (const [i, selectedKey] of [...keys].entries()) {
    result = await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey, customText: custom[i + 1] || '' }));
  }
  const { issues } = await orchestrator.runJudges(session.id);
  return { orchestrator, session: result.session, doc: result.session.document, issues };
}

const IDEAS = {
  'trường học': 'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.',
  'bán hàng': 'Phần mềm quản lý bán hàng cho tiệm tạp hóa nhỏ, có ghi nợ khách quen',
  'đặt lịch': 'Ứng dụng đặt lịch cho phòng khám nha khoa',
  'nghiên cứu': 'Công cụ trích xuất thông tin từ bài báo',
  'lĩnh vực khác': 'Theo dõi bảo trì thiết bị',
};

for (const [domain, idea] of Object.entries(IDEAS)) {
  test(`Đặc tả Demo nhất quán với mọi lựa chọn ở bước 2 đến 5: ${domain}`, async () => {
    for (let n = 0; n < 81; n += 1) {
      const keys = `A${[27, 9, 3, 1].map((d) => 'ABC'[Math.floor(n / d) % 3]).join('')}A`;
      const { doc, issues } = await build(idea, keys);
      const at = `${domain} ${keys}`;
      const known = requirementIds(doc);

      assert.equal(doc.useCases.length, doc.features.length, `${at}: thiếu Use Case`);
      assert.ok(doc.useCases.every((u) => u.exceptionFlows.length && u.preconditions.length && u.postconditions.length && u.ruleIds.length && doc.actors.includes(u.actor)), `${at}: Use Case sơ sài`);
      assert.equal(new Set(doc.useCases.map((u) => u.mainFlow)).size, doc.useCases.length, `${at}: luồng chính trùng nhau`);
      assert.ok(doc.businessRules.length > doc.features.length, `${at}: ít quy tắc`);
      assert.deepEqual(dependencyProblems(doc.architecture.components), { missing: [], cycle: null }, at);
      assert.ok(doc.architecture.entities.length >= 3 && doc.architecture.alternatives.length >= 2, `${at}: kiến trúc sơ sài`);
      assert.ok(doc.risks.length >= 5 && doc.risks.every((r) => r.mitigation && r.contingency && r.owner), `${at}: rủi ro`);
      assert.ok(traceMatrix(doc).every((r) => r.tests.length), `${at}: yêu cầu chưa có test`);
      assert.ok(doc.testCases.every((t) => !t.derived && t.steps.length && t.data && t.refs.length), `${at}: test case sơ sài`);
      for (const { refs } of [...doc.risks, ...doc.testCases]) assert.ok(refs.every((r) => known.has(r)), `${at}: dẫn chiếu sai`);
      assert.doesNotMatch(JSON.stringify(doc), /undefined|\{(actor|approver|feature|path|entity)\}/, at);

      // Bảng nào được dẫn tới bằng khóa ngoại thì phải có trong mô hình dữ liệu.
      const tables = new Set(doc.architecture.entities.map((e) => e.name));
      for (const [column, name] of Object.entries({ hoc_sinh_id: 'HocSinh', san_pham_id: 'SanPham', khach_hang_id: 'KhachHang' })) {
        if (doc.architecture.entities.some((e) => e.fields.some((f) => f.startsWith(column)))) assert.ok(tables.has(name), `${at}: thiếu bảng ${name}`);
      }

      // Chỉ hai lựa chọn thật sự có vấn đề mới bị báo: sửa tự do, và người duyệt không tồn tại.
      const expected = [];
      if (domain === 'trường học' && keys[1] === 'C' && keys[3] === 'B') expected.push('REQ-06');
      if (keys[3] === 'A') expected.push('SEC-01');
      // REQ-MT là mâu thuẫn giữa các mong muốn khách đã chọn, có bài kiểm riêng ở need_consultation.
      assert.deepEqual(issues.map((i) => i.id).filter((id) => !id.startsWith('REQ-MT-')), expected, at);
    }
  });
}

test('Khách tự nhập vai trò và chức năng lạ vẫn được đặc tả riêng', async () => {
  const { doc, issues } = await build('Theo dõi vườn lan', 'ADDBAA', { 2: 'Chủ vườn, Thợ chăm', 3: 'Lịch tưới nước, Tạo mã QR cho chậu' });
  assert.deepEqual(doc.actors, ['Chủ vườn', 'Thợ chăm']);
  assert.ok(doc.apiEndpoints.some((a) => a.includes('/api/v1/tao-ma-qr-cho-chau')));
  assert.ok(doc.architecture.entities.some((e) => e.name === 'TaoMaQrChoChau'));
  assert.deepEqual(issues, []);
});

test('Mức chi tiết ở bước 6 thật sự đổi nội dung', async () => {
  const business = (await build(IDEAS['bán hàng'], 'AAABAB')).doc;
  const technical = (await build(IDEAS['bán hàng'], 'AAABAC')).doc;
  assert.equal(business.apiEndpoints.length, 0);
  assert.ok(technical.apiEndpoints.length > 0);
  assert.equal(technical.uiScreens.length, 0);
});

test('Quy tắc thêm khi xử lý vấn đề của Judge cũng có test case', async () => {
  const { orchestrator, session, issues } = await build(IDEAS['trường học'], 'AAAAAA');
  const updated = await orchestrator.resolveIssue(session.id, issues[0].id, 'Sửa điểm phải có ban giám hiệu phê duyệt.');
  assert.deepEqual(traceMatrix(updated.document).filter((r) => !r.tests.length), []);
});

test('Tên vai trò và tên dự án được đọc đúng từ nhãn phương án', () => {
  assert.deepEqual(splitActors('Chỉ 1 vai trò người dùng chính + Admin'), ['Người dùng chính', 'Admin']);
  assert.deepEqual(splitActors('Ban giám hiệu, Giáo vụ, Giáo viên (chưa mở cho Phụ huynh)'), ['Ban giám hiệu', 'Giáo vụ', 'Giáo viên']);
  assert.deepEqual(splitActors('Chỉ Giáo viên và Học sinh'), ['Giáo viên', 'Học sinh']);
  assert.equal(titleFor(IDEAS['bán hàng']), 'Phần mềm quản lý bán hàng cho tiệm tạp hóa nhỏ');
  assert.equal(titleFor('Tôi muốn xây dựng một ứng dụng nhắc uống thuốc.'), 'Ứng dụng nhắc uống thuốc');
});

/** Lỗi cài sẵn (planted problems): mỗi lỗi chỉ một Judge phải bắt được. */
const VALID = {
  scope: 'Một cửa hàng',
  actors: ['Admin', 'Nhân viên'],
  features: ['Bán hàng'],
  architectureChoice: 'Layered',
  businessRules: [{ id: 'BR-01', title: 'Kho', statement: 'Tồn kho không âm.' }],
  useCases: [{ id: 'UC-01', name: 'Bán', actor: 'Nhân viên', trigger: 'Mở', mainFlow: '1. Bán.', acceptanceCriteria: ['Given'], exceptionFlows: ['1a. Hết hàng'] }],
  architecture: { components: [{ name: 'Web', dependsOn: ['Kho'] }, { name: 'Kho', dependsOn: [] }], entities: [{ name: 'SanPham' }] },
  risks: [{ id: 'RR-01', title: 'Lệch kho', probability: 3, impact: 3, contingency: 'Kiểm kê' }],
  testCases: [{ id: 'TC-01', title: 'Bán quá số', type: 'Phân quyền', refs: ['BR-01', 'UC-01'], expected: 'Từ chối' }],
};
const PLANTED = [
  ['REQ-02', RequirementJudge, { actors: ['Nhân viên'] }],
  ['REQ-04', RequirementJudge, { useCases: [{ ...VALID.useCases[0], actor: 'Kế toán' }] }],
  ['REQ-05', RequirementJudge, { features: ['Bán hàng', 'Công nợ'] }],
  ['REQ-06', RequirementJudge, { businessRules: [{ id: 'BR-01', title: 'Sửa', statement: 'Phải được giáo vụ duyệt.' }] }],
  ['ARCH-03', ArchitectureJudge, { architecture: {} }],
  ['ARCH-04', ArchitectureJudge, { architecture: { ...VALID.architecture, components: [{ name: 'Web', dependsOn: ['Kho'] }, { name: 'Kho', dependsOn: ['Web'] }] } }],
  ['SEC-03', SecurityJudge, { nonFunctionalRequirements: ['Xác thực'], testCases: [{ ...VALID.testCases[0], type: 'Chức năng' }] }],
  ['TEST-03', TestingJudge, { useCases: [{ ...VALID.useCases[0], exceptionFlows: [] }] }],
  ['TEST-04', TestingJudge, { testCases: [] }],
  ['FEAS-03', FeasibilityJudge, { dataStorageChoice: 'SQL', risks: [{ ...VALID.risks[0], contingency: '' }] }],
];
for (const [id, Judge, planted] of PLANTED) {
  test(`Eval - ${id} bị bắt khi cài lỗi, không báo nhầm khi đặc tả đúng`, async () => {
    const found = async (doc) => (await new Judge().evaluate(new SpecDocument(doc), llm)).map((i) => i.id);
    assert.deepEqual(await found({ ...VALID, ...planted }), [id]);
    assert.ok(!(await found(VALID)).includes(id));
  });
}

test('Ứng dụng một vai trò, đã mã hóa: Security Judge không đòi phân quyền, vẫn bắt quyền sửa không giới hạn', async () => {
  const doc = {
    ...VALID,
    actors: ['Người bán hàng'],
    dataStorageChoice: 'SQLite có mã hóa trên điện thoại',
    testCases: [{ ...VALID.testCases[0], type: 'Chức năng' }],
  };
  const found = async (extra) => (await new SecurityJudge().evaluate(new SpecDocument({ ...doc, ...extra }), llm)).map((i) => i.id);
  assert.deepEqual(await found({}), []);
  const businessRules = [{ id: 'BR-01', title: 'Sửa', statement: 'Người bán hàng được xóa mọi giao dịch bất kỳ lúc nào mà không cần qua phê duyệt.' }];
  assert.deepEqual(await found({ businessRules }), ['SEC-01']);
});

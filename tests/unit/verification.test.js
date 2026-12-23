import assert from 'node:assert/strict';
import test from 'node:test';
import { Risk, RiskLevel, SpecDocument, SpecSession } from '../../src/domain/entities.js';
import { buildRisks, buildTestCases, coverGaps, dependencyProblems, rulesWithoutApprover, traceMatrix } from '../../src/domain/verification.js';
import { MarkdownExporter } from '../../src/infrastructure/MarkdownExporter.js';

const base = () =>
  new SpecDocument({
    actors: ['Giáo viên'],
    businessRules: [{ id: 'BR-01', title: 'Thang điểm', statement: 'Điểm từ 0 đến 10.', violation: 'Từ chối ô sai.' }],
    useCases: [{ id: 'UC-01', name: 'Nhập điểm', actor: 'Giáo viên', trigger: 'Mở', mainFlow: '1. Mở lớp. 2. Nhập điểm 8.5 rồi lưu.', postconditions: ['Điểm được lưu.'] }],
    nonFunctionalRequirements: ['Nhanh'],
  });

test('Điểm và mức rủi ro do mã tính, không tin số AI đưa ra', () => {
  const level = (probability, impact) => new Risk({ probability, impact }).level;
  assert.deepEqual([level(1, 2), level(1, 3), level(2, 2), level(2, 3), level(3, 3)], [RiskLevel.LOW, RiskLevel.MEDIUM, RiskLevel.MEDIUM, RiskLevel.HIGH, RiskLevel.HIGH]);
  const risk = new Risk({ probability: 9, impact: 'rất cao', score: 100, level: 'LOW' });
  assert.equal(risk.score, 4);
});

test('Rủi ro nặng đứng trước, mã được đánh lại, dẫn chiếu không có thật bị bỏ', () => {
  const risks = buildRisks(base(), [
    { id: 'X', title: 'Nhẹ', probability: 1, impact: 1, refs: ['BR-99'] },
    { id: 'X', title: 'Nặng', probability: 3, impact: 3, refs: ['BR-01', 'NFR-01', 'UC-07'] },
    { title: '' },
  ]);
  assert.deepEqual(risks.map((r) => [r.id, r.title, r.refs]), [['RR-01', 'Nặng', ['BR-01', 'NFR-01']], ['RR-02', 'Nhẹ', []]]);
});

test('Yêu cầu bị AI bỏ sót được thêm khung test, yêu cầu đã có test thì không thêm', () => {
  const doc = base();
  doc.testCases = buildTestCases(doc, [{ title: 'Nhập 11', refs: ['BR-01', 'BR-77'], steps: ['Nhập 11'], expected: 'Bị từ chối' }]);
  assert.deepEqual(traceMatrix(doc).map((r) => r.tests), [['TC-01'], []]);
  coverGaps(doc);
  coverGaps(doc);
  assert.deepEqual(traceMatrix(doc).map((r) => r.tests), [['TC-01'], ['TC-02']]);
  assert.equal(doc.testCases[1].derived, true);
  assert.deepEqual(doc.testCases[1].steps, ['Mở lớp.', 'Nhập điểm 8.5 rồi lưu.']);
});

test('Phát hiện thành phần phụ thuộc vòng tròn và thành phần không tồn tại', () => {
  const c = (name, ...dependsOn) => ({ name, dependsOn });
  assert.deepEqual(dependencyProblems([c('A', 'B', 'C'), c('B', 'C'), c('C')]), { missing: [], cycle: null });
  assert.deepEqual(dependencyProblems([c('A', 'B'), c('B', 'C'), c('C', 'B')]).cycle, ['B', 'C', 'B']);
  assert.deepEqual(dependencyProblems([c('A', 'Z')]).missing, [{ from: 'A', to: 'Z' }]);
});

test('Người duyệt trong quy tắc phải có trong danh sách tác nhân', () => {
  const roles = (actors, statement) => rulesWithoutApprover(new SpecDocument({ actors, businessRules: [{ id: 'BR-01', statement }] })).map((r) => r.role);
  const byPrincipal = 'Giáo viên phải được ban giám hiệu phê duyệt trước khi sửa điểm.';
  assert.deepEqual(roles(['Giáo viên', 'Học sinh'], byPrincipal), ['ban giám hiệu']);
  assert.deepEqual(roles(['Ban giám hiệu', 'Giáo viên'], byPrincipal), []);
  assert.deepEqual(roles(['Admin', 'Nhân viên'], 'Phải được cấp quản lý phê duyệt.'), []);
  assert.deepEqual(roles(['Nhân viên'], 'Điểm từ 0 đến 10.'), []);
});

test('Dự án lưu từ bản cũ, chưa có rủi ro và test case, vẫn mở và xuất được', () => {
  const session = new SpecSession({ id: 'cu', rawIdea: 'x', document: { businessRules: [{ id: 'BR-01', title: 'A', statement: 'B', sourceStep: 4 }], useCases: [{ id: 'UC-01', name: 'N', actor: 'A', trigger: 'T', mainFlow: '1. X.', acceptanceCriteria: ['Given'] }], architectureChoice: 'Layered' } });
  const markdown = new MarkdownExporter().export(session);
  assert.match(markdown, /## 9\. Đánh giá rủi ro[^\n]*\n\*\(Chưa xác định\)\*/);
  assert.match(markdown, /## 10\. Test case[^\n]*\n\*\(Chưa xác định\)\*/);
});

test('Dữ liệu có dấu | hoặc xuống dòng không làm vỡ bảng', () => {
  const doc = base();
  doc.risks = buildRisks(doc, [{ title: 'a | b\nc', mitigation: 'm' }]);
  const row = new MarkdownExporter().export(new SpecSession({ id: 'x', rawIdea: 'x', document: JSON.parse(JSON.stringify(doc)) })).split('\n').find((l) => l.startsWith('| RR-01'));
  assert.match(row, /a \\\| b c/);
  assert.equal(row.split(/(?<!\\)\|/).length, 13);
});

test('Số thứ tự AI tự đánh bị bỏ để không in hai lần, số tiền ở đầu câu giữ nguyên', () => {
  const [test1] = buildTestCases(base(), [{ title: 'Bán', refs: ['BR-01'], steps: ['1. Nhập tiền.', 'Bước 2: Lưu.', '1.000 đồng bị từ chối'], expected: 'Lưu' }]);
  assert.deepEqual(test1.steps, ['Nhập tiền.', 'Lưu.', '1.000 đồng bị từ chối']);
});

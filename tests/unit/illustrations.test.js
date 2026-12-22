import assert from 'node:assert/strict';
import test from 'node:test';
import { IllustrationRegistry } from '../../src/application/illustrations/Illustrators.js';
import { textWidth, wrapText } from '../../src/application/illustrations/SceneBuilder.js';
import { RuleKind, approvalRoles, ruleKindOf, splitFlow, topicOf } from '../../src/application/illustrations/vocabulary.js';
import { IIllustrator } from '../../src/domain/contracts.js';
import { SpecDocument } from '../../src/domain/entities.js';
import { SvgSceneRenderer } from '../../src/infrastructure/SvgSceneRenderer.js';

const registry = new IllustrationRegistry();
const ids = (initial) => registry.drawAll(new SpecDocument(initial)).map((s) => s.id);
const textOf = (scene) => scene.shapes.filter((s) => s.type === 'text').map((s) => s.lines.join(' ')).join('\n');

const FULL = {
  projectTitle: 'Hệ thống Quản lý Học sinh THPT',
  scope: 'Quản lý một trường THPT duy nhất',
  actors: ['Ban giám hiệu', 'Giáo viên', 'Phụ huynh'],
  features: ['Quản lý điểm', 'Điểm danh'],
  businessRules: [{ id: 'BR-01', title: 'Sửa điểm', statement: 'Giáo viên phải gửi yêu cầu và được ban giám hiệu phê duyệt trước khi sửa điểm.' }],
  architectureChoice: 'Modular Monolith',
  dataStorageChoice: 'SQL',
  useCases: [{ id: 'UC-01', name: 'Quản lý điểm', actor: 'Giáo viên', trigger: '', mainFlow: '1. Xác thực quyền. 2. Nhập điểm. 3. Lưu.' }],
  uiScreens: ['Màn hình Đăng nhập', 'Màn hình Quản lý điểm'],
};

test('Hình xuất hiện dần theo dữ liệu đã phỏng vấn', () => {
  assert.deepEqual(ids({}), []);
  assert.deepEqual(ids({ scope: 'Một trường' }), ['tong-the']);
  assert.deepEqual(ids({ scope: 'Một trường', features: ['Điểm danh'] }), ['tong-the', 'man-hinh']);
  assert.equal(ids(FULL).length, 6);
});

test('Phần khách chưa chốt được nói rõ thay vì tự điền', () => {
  const [overview] = registry.drawAll(new SpecDocument({ scope: 'Một trường' }));
  assert.match(textOf(overview), /Chưa chốt ai sẽ dùng/);
  assert.match(textOf(overview), /Chưa chốt chức năng/);
});

test('Mọi khối nằm trong khung và chữ không vượt bề ngang hình', () => {
  const long = 'Một chức năng có tên rất dài để kiểm tra việc ngắt dòng trong từng ô của hình minh họa';
  const many = Array.from({ length: 14 }, (_, i) => `${long} số ${i}`);
  const heavy = {
    ...FULL,
    projectTitle: long,
    actors: many,
    features: many,
    uiScreens: many,
    keyProblems: many,
    businessRules: many.map((statement, i) => ({ id: `BR-${i}`, title: long, statement: `${statement} phải được quản lý phê duyệt` })),
    useCases: many.map((name, i) => ({ id: `UC-${i}`, name, actor: many[i], mainFlow: `1. ${long}. 2. ${long}. 3. ${long}. 4. ${long}.` })),
  };
  for (const doc of [FULL, heavy]) {
    for (const scene of registry.drawAll(new SpecDocument(doc))) {
      for (const s of scene.shapes) {
        if (s.type === 'rect') {
          assert.ok(s.x >= 0 && s.x + s.w <= scene.width + 0.1 && s.y + s.h <= scene.height, `${scene.id}: khối tràn khung`);
        }
        if (s.type === 'text') {
          assert.ok(s.y + (s.lines.length - 1) * s.lineHeight <= scene.height, `${scene.id}: chữ tràn đáy`);
          for (const line of s.lines) {
            const w = textWidth(line, s.size);
            const left = s.anchor === 'middle' ? s.x - w / 2 : s.x;
            assert.ok(left >= 0 && left + w <= scene.width, `${scene.id}: chữ tràn ngang "${line}"`);
          }
        }
      }
    }
  }
});

test('Quy tắc được phân loại đúng và chỉ dùng vai trò có tên trong câu', () => {
  assert.equal(ruleKindOf('Hệ thống khóa quyền chỉnh sửa điểm ngay sau khi công bố.'), RuleKind.LOCKED);
  assert.equal(ruleKindOf('Không được sửa, chỉ được tạo bản ghi điều chỉnh mới.'), RuleKind.LOCKED);
  assert.equal(ruleKindOf('Được sửa tự do bất cứ lúc nào.'), RuleKind.FREE);
  assert.equal(ruleKindOf('Chỉ được sửa khi có yêu cầu và cấp quản lý phê duyệt.'), RuleKind.APPROVAL);
  assert.equal(ruleKindOf('Đơn nhỏ không cần quản lý phê duyệt.'), RuleKind.OTHER);
  assert.equal(ruleKindOf('Chạy trên mọi trình duyệt phổ biến.'), RuleKind.OTHER);
  assert.deepEqual(approvalRoles(FULL.businessRules[0].statement, FULL.actors), { requester: 'Giáo viên', approver: 'Ban giám hiệu' });
  assert.deepEqual(approvalRoles('Phải được phê duyệt.', FULL.actors), { requester: 'Người cần thực hiện', approver: 'Người có quyền duyệt' });
});

test('Chọn hình theo nội dung: điểm danh khác quản lý điểm', () => {
  assert.equal(topicOf('Điểm danh').screen, 'checklist');
  assert.equal(topicOf('Quản lý điểm').screen, 'table');
  assert.equal(topicOf('Thời khóa biểu').screen, 'calendar');
  assert.equal(topicOf('Quản lý kho').icon, 'cart');
  assert.equal(topicOf('Danh sách nha khoa').icon, 'doc');
  assert.equal(topicOf('Lịch sử thay đổi').icon, 'doc');
});

test('Tách luồng chính và ngắt dòng', () => {
  assert.deepEqual(splitFlow('1. Đăng nhập. 2. Nhập điểm lớp 10.5 rồi lưu. 3. Lưu.'), ['Đăng nhập', 'Nhập điểm lớp 10.5 rồi lưu', 'Lưu']);
  assert.deepEqual(splitFlow(['1. Mở', { name: 'Lưu' }]), ['Mở', 'Lưu']);
  assert.ok(wrapText('a'.repeat(300), 100, 15, 2).length === 2);
});

test('Dữ liệu từ người dùng hoặc AI không chèn được thẻ vào SVG', () => {
  const [scene] = registry.drawAll(new SpecDocument({ scope: '<script>x</script>\u0001', actors: ['<b onclick="x">'] }));
  const svg = new SvgSceneRenderer().render(scene);
  assert.doesNotMatch(svg, /<script|<b |\u0001/);
  assert.match(svg, /&lt;script&gt;/);
});

test('OCP: thêm loại hình mới mà không sửa registry', () => {
  class Custom extends IIllustrator {
    canDraw() { return true; }
    draw() { return { id: 'moi' }; }
  }
  assert.deepEqual(new IllustrationRegistry([new Custom()]).drawAll(new SpecDocument()), [{ id: 'moi' }]);
});

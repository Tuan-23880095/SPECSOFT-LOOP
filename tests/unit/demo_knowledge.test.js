import assert from 'node:assert/strict';
import test from 'node:test';
import { actorFor, analyzeIdeaOffline } from '../../src/infrastructure/DemoKnowledge.js';

test('Nhận lĩnh vực theo nguyên từ: "nha khoa", "không" không bị hiểu là "kho"', () => {
  const topic = (idea) => analyzeIdeaOffline(idea).topics[0];
  assert.equal(topic('Phần mềm cho phòng khám nha khoa'), 'Đặt lịch');
  assert.equal(topic('Ứng dụng ghi chú không cần mạng'), 'Phần mềm quản lý');
  assert.equal(topic('Theo dõi giá thị trường và địa điểm du lịch'), 'Phần mềm quản lý');
  assert.equal(topic('Quản lý kho vật tư'), 'Bán hàng');
  assert.equal(topic('Quản lý điểm của trường'), 'Giáo dục');
  assert.equal(topic('Quản lý điểm của trường'.normalize('NFD')), 'Giáo dục');
});

test('Use case được gán cho vai trò thật sự làm việc đó', () => {
  const full = ['Ban giám hiệu', 'Giáo viên', 'Học sinh', 'Phụ huynh'];
  assert.equal(actorFor('Quản lý điểm', full), 'Giáo viên');
  assert.equal(actorFor('Điểm danh', full), 'Giáo viên');
  assert.equal(actorFor('Thời khóa biểu', full), 'Ban giám hiệu');
  assert.equal(actorFor('Hồ sơ học sinh', full), 'Giáo viên');
  assert.equal(actorFor('Hồ sơ học sinh', ['Ban giám hiệu', 'Giáo vụ', 'Giáo viên']), 'Giáo vụ');
  const generic = ['Quản trị viên (Admin)', 'Nhân viên nghiệp vụ', 'Khách hàng cuối'];
  assert.equal(actorFor('Cổng người dùng tự phục vụ', generic), 'Khách hàng cuối');
  assert.equal(actorFor('Quy trình xử lý nghiệp vụ', generic), 'Nhân viên nghiệp vụ');
  assert.equal(actorFor('Việc chưa có quy tắc', generic), 'Quản trị viên (Admin)');
});

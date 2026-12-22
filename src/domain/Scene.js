/**
 * Một hình minh họa ở dạng dữ liệu: danh sách nét vẽ, chưa gắn với SVG hay trình duyệt.
 * Màu là tên trong bảng màu (ví dụ 'luc', 'lam'), nơi hiển thị tự đổi ra mã màu.
 */
export class Scene {
  constructor({ id, title, width, height, shapes }) {
    this.id = id;
    this.title = title;
    this.width = width;
    this.height = height;
    this.shapes = Object.freeze([...shapes]);
  }
}

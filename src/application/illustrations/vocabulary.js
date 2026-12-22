/** Đọc nội dung đặc tả để chọn hình phù hợp: biểu tượng, kiểu màn hình, kiểu quy tắc. */

/** LLM thật đôi khi trả object hoặc danh sách ở chỗ cần chuỗi. */
export function toText(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join('. ');
  if (typeof value === 'object') return toText(value.name ?? value.title ?? value.label ?? value.description);
  return String(value).trim();
}

export function toTextList(value) {
  return (Array.isArray(value) ? value : [value]).map(toText).filter(Boolean);
}

export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Xếp từ cụ thể đến chung: "điểm danh" phải được xét trước "điểm". */
const TOPICS = [
  { pattern: /đăng nhập|phân quyền|bảo mật|tài khoản/i, icon: 'lock', screen: 'login' },
  { pattern: /điểm danh|chuyên cần|kiểm tra|duyệt/i, icon: 'check', screen: 'checklist' },
  { pattern: /thời khóa biểu|lịch(?! sử)|đặt phòng|đặt chỗ/i, icon: 'calendar', screen: 'calendar' },
  { pattern: /báo cáo|thống kê|bảng điều khiển|dashboard|biểu đồ/i, icon: 'chart', screen: 'report' },
  { pattern: /thông báo|nhắc|tin nhắn|chat/i, icon: 'bell', screen: 'feed' },
  { pattern: /hồ sơ|cá nhân|khách hàng|người dùng/i, icon: 'profile', screen: 'profile' },
  { pattern: /đơn hàng|giỏ hàng|bán hàng|sản phẩm|(?<!\p{L})kho(?!\p{L})/iu, icon: 'cart', screen: 'table' },
  { pattern: /tìm kiếm|tra cứu/i, icon: 'search', screen: 'table' },
  { pattern: /quy trình|xử lý/i, icon: 'flow', screen: 'checklist' },
];
const DEFAULT_TOPIC = { icon: 'doc', screen: 'table' };

export function topicOf(text) {
  return TOPICS.find((t) => t.pattern.test(text)) || DEFAULT_TOPIC;
}

export const RuleKind = Object.freeze({ APPROVAL: 'approval', LOCKED: 'locked', FREE: 'free', OTHER: 'other' });

export function ruleKindOf(statement) {
  if (/không (được|thể|cho)( phép)? (sửa|chỉnh)|khóa quyền/i.test(statement)) return RuleKind.LOCKED;
  if (/không (cần|phải)[^.]*duyệt/i.test(statement)) return RuleKind.OTHER;
  if (/(phê|xét|được|quản lý|phải) duyệt/i.test(statement)) return RuleKind.APPROVAL;
  if (/được (phép )?sửa[^.]*(bất cứ lúc nào|tự do)/i.test(statement)) return RuleKind.FREE;
  return RuleKind.OTHER;
}

/** Ai gửi và ai duyệt, chỉ lấy vai trò thật sự có tên trong câu quy tắc. */
export function approvalRoles(statement, actors) {
  const text = statement.toLowerCase();
  const approveAt = text.search(/(phê|xét|được|quản lý|phải) duyệt/);
  const named = actors
    .map((name) => ({ name, at: text.indexOf(name.toLowerCase()) }))
    .filter((a) => a.at >= 0 && a.at < approveAt)
    .sort((a, b) => a.at - b.at);
  const approver = named.at(-1)?.name;
  const requester = named.length > 1 ? named[0].name : null;
  return { requester: requester || 'Người cần thực hiện', approver: approver || 'Người có quyền duyệt' };
}

/** Tách "1. … 2. … 3. …" thành từng bước. */
export function splitFlow(mainFlow) {
  if (Array.isArray(mainFlow)) return toTextList(mainFlow).map((s) => s.replace(/^\d+[.)]\s*/, ''));
  return toText(mainFlow)
    .split(/(?:^|\s)\d+[.)]\s+|\n+/)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean);
}

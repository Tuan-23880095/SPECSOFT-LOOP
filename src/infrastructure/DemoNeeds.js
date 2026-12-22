import { fillTerms, findPhrase, normalizeText, phrasePattern } from '../application/needs/language.js';
import { isSchoolIdea } from './DemoKnowledge.js';

/**
 * Phần đọc hiểu mong muốn khách ở Demo Mode: nhận tín hiệu theo cụm từ tiếng Việt.
 * Bộ cụm từ do nhóm soạn, chỉ bắt được cách nói thường gặp; AI thật thay phần này khi có.
 */

/** [khía cạnh, cách hiểu, độ mạnh, cụm từ]. */
const RULES = [
  ['audience', 'external', 'strong', '(?:phụ huynh|khách(?: hàng)?|bệnh nhân|người mua|học sinh|sinh viên) (?:có thể |được |sẽ |muốn )?(?:tự |vào |xem |đặt |đăng ký |tra cứu |nhận |theo dõi )+'],
  ['audience', 'external', 'medium', 'phụ huynh|bệnh nhân|người mua|công khai|cho khách(?: hàng)?'],
  ['audience', 'internal', 'strong', 'nội bộ|chỉ (?:có )?(?:nhân viên|giáo viên|người trong|kế toán|chúng tôi|mình tôi)[\\p{L} ]{0,20}(?:dùng|xem|sử dụng)'],
  ['audience', 'internal', 'weak', 'nhân viên|kế toán|giáo vụ|thủ kho'],
  ['priority', 'speed', 'strong', 'càng sớm càng tốt|gấp|(?:làm|có|xong|ra mắt|chạy) (?:thật |cho )?(?:nhanh|sớm)|ngay (?:tuần|tháng) (?:này|sau)'],
  ['priority', 'speed', 'medium', 'ít tiền|rẻ|tiết kiệm|kinh phí (?:ít|thấp|hạn chế|eo hẹp)|đơn giản thôi|gọn nhẹ|làm thử'],
  ['priority', 'safety', 'strong', 'bảo mật|không (?:được |thể )?(?:để )?(?:sai|sai sót|lộ|rò rỉ)|thất thoát|gian lận'],
  ['priority', 'safety', 'medium', 'an toàn|chính xác|chặt chẽ|kiểm soát|phân quyền|minh bạch|sai sót|nhầm lẫn|mất dữ liệu|dữ liệu cá nhân'],
  ['priority', 'ease', 'strong', 'dễ (?:dùng|sử dụng|xài|hiểu)|(?:không|ít|chưa) (?:rành|giỏi|quen|biết)[\\p{L} ]{0,12}(?:công nghệ|máy tính|máy móc|vi tính)|lớn tuổi|thân thiện'],
  ['priority', 'ease', 'medium', 'tiện|dễ dàng|bấm là|vài thao tác'],
  ['motive', 'paper', 'strong', 'sổ sách|sổ tay|ghi tay|ghi sổ|excel|bảng tính|giấy tờ|file rời|chép tay|nhập tay'],
  ['motive', 'visibility', 'strong', 'báo cáo|thống kê|số liệu|doanh thu|lãi lỗ'],
  ['motive', 'visibility', 'medium', 'nắm được|theo dõi|biết được|tổng hợp'],
  ['motive', 'service', 'strong', '(?:chờ|đợi) (?:lâu|mãi)|thông báo|nhắc (?:lịch|hẹn|nhở)|gọi điện|trả lời khách|hỏi đi hỏi lại'],
  ['motive', 'service', 'medium', 'đặt lịch|đặt phòng|đặt chỗ|liên lạc|chăm sóc khách'],
  ['device', 'phone', 'strong', 'điện thoại|di động|mobile|smartphone'],
  ['device', 'phone', 'medium', 'app|zalo|đi giao|ngoài đường|quét mã'],
  ['device', 'desktop', 'strong', 'máy tính (?:bàn|văn phòng|ở|tại)|trên máy tính|laptop|pc'],
  ['device', 'desktop', 'medium', 'văn phòng|tại quầy|quầy thu ngân'],
  ['scale', 'multi', 'strong', 'nhiều (?:trường|chi nhánh|cơ sở|công ty|cửa hàng|đơn vị|phòng khám)|chuỗi (?:cửa hàng|quán|siêu thị)|\\d+ (?:chi nhánh|cơ sở|cửa hàng|trường)|toàn (?:tỉnh|quốc|thành phố)|sở giáo dục'],
  ['scale', 'small', 'strong', '(?:quán|tiệm|shop|cửa hàng|trung tâm|nhóm|lớp|đội) nhỏ|(?:vài|mấy) (?:người|lớp|nhân viên)|một mình|hộ kinh doanh|gia đình'],
  ['scale', 'single', 'medium', '(?:một|1) (?:trường|công ty|phòng khám|bệnh viện|cơ quan)|(?:trường|công ty|phòng khám|bệnh viện|cơ quan) (?:của )?(?:tôi|em|mình|chúng tôi)'],
  ['change', 'locked', 'strong', 'không (?:ai )?(?:được|cho) (?:phép )?(?:sửa|chỉnh)|khóa (?:sổ|điểm|số liệu|dữ liệu)'],
  ['change', 'approval', 'strong', 'phê duyệt|(?:phải|cần|có người|chờ|quản lý|hiệu trưởng|sếp) (?:xét )?duyệt|xin phép'],
  ['change', 'free', 'strong', '(?:sửa|chỉnh) (?:lại )?(?:thoải mái|tự do|bất cứ lúc nào|lúc nào cũng được)|tự sửa'],
].map(([dimension, value, strength, source]) => ({ dimension, value, strength, pattern: phrasePattern(source) }));

export function extractSignalsOffline(text) {
  const spoken = normalizeText(text);
  const signals = [];
  for (const { pattern, ...signal } of RULES) {
    const found = findPhrase(spoken, pattern);
    if (found) signals.push({ ...signal, quote: found.quote });
  }
  return { signals };
}

const TERMS = [
  [isSchoolIdea, { org: 'nhà trường', client: 'phụ huynh và học sinh', record: 'điểm và hồ sơ' }],
  ['phòng khám|bệnh nhân|bệnh viện|khám bệnh', { org: 'phòng khám', client: 'bệnh nhân', record: 'lịch khám' }],
  ['đặt lịch|đặt phòng|đặt chỗ|lịch hẹn', { org: 'cơ sở', client: 'khách đặt lịch', record: 'lịch hẹn' }],
  ['bán hàng|cửa hàng|shop|đơn hàng|quán|tiệm|kho', { org: 'cửa hàng', client: 'khách mua', record: 'đơn hàng và tồn kho' }],
].map(([match, terms]) => ({ terms, matches: typeof match === 'function' ? match : (idea) => Boolean(findPhrase(idea, phrasePattern(match))) }));

export function phraseQuestionOffline({ rawIdea, template }) {
  const terms = TERMS.find((t) => t.matches(normalizeText(rawIdea)))?.terms || {};
  return { question: fillTerms(template.question, terms), options: template.options.map((o) => fillTerms(o, terms)) };
}

/** Phương án A, B, C của mỗi bước phục vụ mong muốn nào. */
const SUPPORTS = {
  1: [{ scale: 'single' }, { scale: 'multi' }, { scale: 'small' }],
  2: [{ audience: 'external' }, { audience: 'internal' }, { audience: 'internal', scale: 'small' }],
  3: {
    school: [{ motive: 'paper' }, { motive: 'visibility', audience: 'internal' }, { motive: 'service', audience: 'external', priority: 'ease' }],
    generic: [{ motive: 'visibility', priority: 'safety' }, { motive: 'paper', priority: 'speed' }, { motive: 'service', audience: 'external', priority: 'ease' }],
  },
  4: [{ change: 'free' }, { change: 'approval' }, { change: 'locked' }],
  5: [{ scale: 'single' }, { scale: 'small', priority: 'speed' }, { scale: 'multi', priority: 'safety' }],
};

export function withSupports(taskType, result, isSchool) {
  const entry = SUPPORTS[/^step_(\d)_prompt$/.exec(taskType)?.[1]];
  if (!entry) return result;
  const rows = Array.isArray(entry) ? entry : entry[isSchool ? 'school' : 'generic'];
  return { ...result, options: result.options.map((o, i) => (rows[i] ? { ...o, supports: rows[i] } : o)) };
}

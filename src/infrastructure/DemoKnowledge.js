import { phrasePattern } from '../application/needs/language.js';

/**
 * Tri thức dựng sẵn cho Demo Mode: nhận diện lĩnh vực theo từ khóa và
 * phần đối sánh phương án của từng bước. Không gọi mạng.
 */

/** So nguyên từ, để "kho" không khớp với "khoa", "không". Bỏ cờ g vì test() với cờ g nhớ vị trí cũ. */
const words = (source) => new RegExp(phrasePattern(source).source, 'iu');
const SCHOOL = words('học sinh|(?<!(?:môi|thị|công|quảng|hiện|chủ) )trường|(?<!(?:địa|thời|quan|ưu|nhược|đặc|trọng) )điểm(?! bán)|cấp 3|thpt|phụ huynh');
export const isSchoolIdea = (idea = '') => SCHOOL.test(idea.normalize('NFC'));

const DOMAINS = [
  {
    pattern: SCHOOL,
    topics: ['Giáo dục', 'Quản lý học sinh', 'Phân quyền'],
    goal: 'gom hồ sơ, điểm số và chuyên cần của học sinh về một nơi, mỗi vai trò chỉ thấy phần dữ liệu của mình',
    problems: [
      'Điểm và hồ sơ dễ nằm rải rác ở nhiều sổ, nhiều file',
      'Chưa rõ ai được sửa điểm và sửa khi nào',
      'Dữ liệu học sinh là dữ liệu cá nhân, cần kiểm soát truy cập',
    ],
  },
  {
    pattern: words('bán hàng|cửa hàng|shop|đơn hàng|thương mại|kho'),
    topics: ['Bán hàng', 'Đơn hàng', 'Tồn kho'],
    goal: 'theo dõi trọn vòng đời đơn hàng, từ lúc đặt đến lúc giao, và giữ số tồn kho khớp thực tế',
    problems: [
      'Tồn kho dễ lệch khi nhiều đơn vào cùng lúc',
      'Chưa rõ quy tắc hủy đơn, đổi trả và hoàn tiền',
      'Cần đối soát được thanh toán với đơn hàng',
    ],
  },
  {
    pattern: words('đặt lịch|đặt phòng|đặt chỗ|lịch hẹn|phòng khám|bệnh nhân|bệnh viện|khám bệnh'),
    topics: ['Đặt lịch', 'Lịch hẹn', 'Thông báo'],
    goal: 'cho người dùng tự chọn khung giờ còn trống và giúp bên cung cấp dịch vụ quản lý lịch không bị trùng',
    problems: [
      'Hai người có thể giữ cùng một khung giờ',
      'Chưa rõ quy tắc hủy hẹn và vắng mặt',
      'Cần nhắc lịch đúng lúc, đúng người',
    ],
  },
  {
    pattern: words('nghiên cứu|paper|bài báo|prompt|llm|trích xuất'),
    topics: ['Nghiên cứu AI', 'Trích xuất thông tin', 'Kiểm chứng nguồn'],
    goal: 'xử lý tài liệu nguồn bằng AI, đồng thời giữ được bằng chứng để người dùng kiểm tra lại từng kết quả',
    problems: [
      'AI có thể đưa ra thông tin không có trong tài liệu nguồn',
      'Cần cách đối chiếu từng kết quả với đoạn trích gốc',
      'Chưa rõ tiêu chí để coi một kết quả là đạt',
    ],
  },
];

const GENERIC = {
  topics: ['Phần mềm quản lý'],
  goal: 'đưa công việc này lên một hệ thống chung, có người dùng, dữ liệu và quy tắc xử lý rõ ràng',
  problems: [
    'Chưa rõ quy mô và phạm vi của phiên bản đầu',
    'Chưa rõ ai dùng hệ thống và mỗi người được làm gì',
    'Chưa có quy tắc nghiệp vụ để kiểm thử',
  ],
};

export function analyzeIdeaOffline(idea) {
  const domain = DOMAINS.find((d) => d.pattern.test(idea.normalize('NFC')));
  const { topics, goal, problems } = domain || GENERIC;
  const wish = idea
    .trim()
    .replace(/[.!?…]+$/, '')
    .replace(/^(tôi|em|mình|chúng tôi|nhóm em)\s+(đang\s+)?(muốn|cần)\s+/i, '');
  const lowerFirst = wish.charAt(0).toLowerCase() + wish.slice(1);
  const wordCount = idea.trim().split(/\s+/).length;
  // Ý tưởng một câu luôn còn thiếu quy tắc nghiệp vụ, nên Demo Mode không bao giờ tự nhận "Cao".
  const confidence = domain && wordCount >= 8 ? 'MEDIUM' : 'LOW';
  return {
    summary: `Hệ thống hiểu rằng bạn muốn ${lowerFirst}. Mục tiêu là ${goal}.`,
    problems,
    confidence,
    topics,
  };
}

/** [chức năng, vai trò làm việc đó, xếp theo mức phù hợp]. Dòng cụ thể đứng trước dòng chung. */
const RESPONSIBILITIES = [
  ['điểm danh|chuyên cần', ['giáo viên']],
  ['thời khóa biểu', ['giáo vụ', 'ban giám hiệu']],
  ['báo cáo|thống kê|bảng điều khiển|phân quyền|danh mục', ['ban giám hiệu', 'quản trị|admin']],
  ['hồ sơ', ['giáo vụ', 'giáo viên', 'nhân viên']],
  ['tự phục vụ|cổng người dùng', ['khách hàng', 'người dùng']],
  ['điểm|thông báo phụ huynh', ['giáo viên']],
  ['quy trình|nhập liệu|tra cứu|thông báo|đơn hàng|tồn kho', ['nhân viên', 'người dùng']],
].map(([feature, roles]) => ({ feature: words(feature), roles: roles.map(words) }));

/** Vai trò hợp lý nhất cho một chức năng; không có quy tắc nào khớp thì để vai trò đầu tiên. */
export function actorFor(feature, actors) {
  const rule = RESPONSIBILITIES.find((r) => r.feature.test(feature));
  for (const role of rule?.roles || []) {
    const actor = actors.find((a) => role.test(a));
    if (actor) return actor;
  }
  return actors[0];
}

/** Mỗi dòng: [phù hợp khi, điểm mạnh, điểm cần lưu ý] cho phương án A, B, C. */
const COMPARISONS = {
  2: {
    school: {
      rows: [
        ['Trường muốn phụ huynh theo dõi trực tiếp', 'Đủ vai trò, giảm việc báo tin thủ công', 'Phải quản lý nhiều tài khoản và quyền xem hơn'],
        ['Trường triển khai nội bộ trước', 'Phân quyền gọn, có giáo vụ xử lý hồ sơ', 'Phụ huynh vẫn phải nhận tin qua kênh khác'],
        ['Thử nghiệm ở vài lớp', 'Làm nhanh, ít màn hình', 'Thiếu người phê duyệt khi sửa điểm'],
      ],
      recommendation: { key: 'A', reason: 'Có ban giám hiệu để phê duyệt và có phụ huynh là người cần xem kết quả, nên các quy tắc ở bước sau có đủ vai trò để áp dụng.' },
    },
    generic: {
      rows: [
        ['Khách hàng tự thao tác trên hệ thống', 'Bao trọn quy trình từ khách đến quản trị', 'Cần bảo mật tốt hơn vì mở ra bên ngoài'],
        ['Chỉ dùng trong tổ chức', 'Phân quyền đơn giản, triển khai nhanh', 'Khách hàng chưa tự phục vụ được'],
        ['Bản đầu cần gọn nhất', 'Ít màn hình, dễ kiểm thử', 'Khó tách quyền khi đội ngũ lớn lên'],
      ],
      recommendation: { key: 'A', reason: 'Tách ba vai trò ngay từ đầu giúp quy tắc phân quyền rõ ràng, tránh phải sửa lại mô hình dữ liệu về sau.' },
    },
  },
  3: {
    school: {
      rows: [
        ['Muốn phủ hoạt động hằng ngày của trường', 'Đủ bốn nghiệp vụ chính, dữ liệu liên thông', 'Khối lượng lớn nhất trong ba phương án'],
        ['Ưu tiên kết quả học tập', 'Tập trung, có báo cáo cho ban giám hiệu', 'Điểm danh vẫn làm ngoài hệ thống'],
        ['Ưu tiên chuyên cần và liên lạc', 'Phụ huynh thấy lợi ích sớm', 'Chưa có quản lý điểm'],
      ],
      recommendation: { key: 'A', reason: 'Bốn chức năng này dùng chung hồ sơ học sinh, làm cùng lúc sẽ tránh nhập dữ liệu hai lần.' },
    },
    generic: {
      rows: [
        ['Quy trình nghiệp vụ là phần cốt lõi', 'Có xử lý, thống kê và phân quyền', 'Khối lượng lớn nhất trong ba phương án'],
        ['Cần thay sổ sách, bảng tính', 'Làm nhanh, dễ đưa vào dùng', 'Chưa có quy trình phê duyệt'],
        ['Người dùng cuối là trọng tâm', 'Giảm việc cho nhân viên', 'Cần đầu tư giao diện và hỗ trợ'],
      ],
      recommendation: { key: 'A', reason: 'Quy trình xử lý nghiệp vụ là nơi có nhiều quy tắc cần đặc tả và kiểm thử nhất.' },
    },
  },
  4: {
    school: {
      rows: [
        ['Trường nhỏ, tin cậy lẫn nhau', 'Nhanh, không cần chờ', 'Khó truy trách nhiệm khi điểm bị đổi'],
        ['Cần sửa sai sót nhưng phải kiểm soát', 'Có người chịu trách nhiệm và có vết', 'Thêm một bước phê duyệt'],
        ['Quy chế yêu cầu khóa điểm', 'Dữ liệu ổn định tuyệt đối', 'Nhập nhầm sẽ rất khó xử lý'],
      ],
      recommendation: { key: 'B', reason: 'Vẫn sửa được khi nhập nhầm, nhưng mọi thay đổi đều có người duyệt và để lại dấu vết.' },
    },
    generic: {
      rows: [
        ['Dữ liệu ít rủi ro', 'Nhanh, không cần chờ', 'Khó truy trách nhiệm khi dữ liệu bị đổi'],
        ['Cần sửa sai sót nhưng phải kiểm soát', 'Có người chịu trách nhiệm và có vết', 'Thêm một bước phê duyệt'],
        ['Dữ liệu tài chính, cần đối soát', 'Giữ nguyên lịch sử gốc', 'Người dùng phải quen với bút toán điều chỉnh'],
      ],
      recommendation: { key: 'B', reason: 'Cân bằng giữa linh hoạt và kiểm soát, dễ viết tiêu chí kiểm thử.' },
    },
  },
  5: {
    rows: [
      ['Một nhóm nhỏ phát triển, quy mô vừa', 'Triển khai một khối, ranh giới module rõ', 'Cần kỷ luật để module không dính nhau'],
      ['Dữ liệu có phần linh hoạt', 'Quen thuộc, dễ phân công theo tầng', 'Nghiệp vụ dễ bị rải ra nhiều tầng'],
      ['Nghiệp vụ phức tạp, cần kiểm thử kỹ', 'Nghiệp vụ độc lập với giao diện và CSDL', 'Nhiều lớp trung gian, khởi đầu chậm hơn'],
    ],
    recommendation: { key: 'A', reason: 'Vận hành đơn giản như một ứng dụng duy nhất mà vẫn tách được module khi cần mở rộng.' },
  },
  6: {
    rows: [
      ['Giao cho nhóm lập trình làm ngay', 'Đủ thông tin từ nghiệp vụ đến giao diện', 'Tài liệu dài, cần thời gian đọc lại'],
      ['Cần thống nhất nghiệp vụ trước', 'Người không chuyên kỹ thuật đọc được', 'Lập trình viên phải tự thiết kế API'],
      ['Tích hợp với hệ thống có sẵn', 'Rõ hợp đồng dữ liệu', 'Khó duyệt với người dùng nghiệp vụ'],
    ],
    recommendation: { key: 'A', reason: 'Năm AI Judge ở bước sau cần đủ các phần này để phản biện.' },
  },
};

/** Gắn phần đối sánh và đề xuất vào câu hỏi của bước, nếu có. */
export function withComparison(taskType, result, isSchool) {
  const step = /^step_(\d)_prompt$/.exec(taskType)?.[1];
  const entry = COMPARISONS[step];
  if (!entry) return result;
  const { rows, recommendation } = entry.rows ? entry : entry[isSchool ? 'school' : 'generic'];
  return {
    ...result,
    recommendation,
    options: result.options.map((opt, i) => {
      if (!rows[i]) return opt;
      const [fit, pros, cons] = rows[i];
      return { ...opt, fit, pros, cons };
    }),
  };
}

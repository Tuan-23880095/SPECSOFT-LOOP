/**
 * Khách hàng giả lập để so sánh các cách chọn câu hỏi, không cần AI hay mạng.
 * Ý tưởng lấy từ ReqElicitGym (arXiv 2602.18306): khách giấu sẵn yêu cầu, người hỏi phải khơi ra.
 *
 * truth: mong muốn thật. said: khía cạnh đã lộ rõ trong lời mở đầu (người soạn tự đánh dấu).
 * vague: từ mơ hồ có trong lời mở đầu, khách có con số trong đầu nhưng chưa nói.
 */
export const CUSTOMERS = [
  { idea: 'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.', truth: { audience: 'external', priority: 'safety', motive: 'paper', device: 'desktop' }, said: [], vague: [] },
  { idea: 'Trường em đang ghi điểm bằng Excel, phụ huynh cứ gọi điện hỏi hoài, em muốn có app cho phụ huynh xem điểm.', truth: { audience: 'external', priority: 'ease', motive: 'service', device: 'phone' }, said: ['audience', 'device'], vague: [] },
  { idea: 'Quán cà phê nhỏ, cần quản lý bán hàng, làm nhanh và rẻ thôi.', truth: { audience: 'internal', priority: 'speed', motive: 'visibility', device: 'phone' }, said: ['priority'], vague: ['fast'] },
  { idea: 'Phòng khám của tôi bệnh nhân chờ lâu quá, muốn cho đặt lịch trên điện thoại, dễ dùng với người lớn tuổi.', truth: { audience: 'external', priority: 'ease', motive: 'service', device: 'phone' }, said: ['audience', 'priority', 'motive', 'device'], vague: ['easy'] },
  { idea: 'Kho hàng hay bị thất thoát, tôi muốn biết ai nhập ai xuất.', truth: { audience: 'internal', priority: 'safety', motive: 'visibility', device: 'desktop' }, said: ['priority'], vague: [] },
  { idea: 'Cần hệ thống nội bộ cho kế toán, số liệu tuyệt đối không được sai, làm trên máy tính văn phòng.', truth: { audience: 'internal', priority: 'safety', motive: 'visibility', device: 'desktop' }, said: ['audience', 'priority', 'device'], vague: [] },
  { idea: 'Shop online của em đông khách, đơn chép tay nên hay sót, muốn gom về một chỗ.', truth: { audience: 'internal', priority: 'ease', motive: 'paper', device: 'phone' }, said: ['motive'], vague: ['many'] },
  { idea: 'Tôi quản lý chuỗi cửa hàng, mỗi tối phải đợi từng nơi báo cáo doanh thu qua Zalo.', truth: { audience: 'internal', priority: 'speed', motive: 'visibility', device: 'phone' }, said: ['motive'], vague: [] },
  { idea: 'Trung tâm tiếng Anh muốn điểm danh và nhắn cho phụ huynh khi con vắng, càng sớm càng tốt.', truth: { audience: 'internal', priority: 'speed', motive: 'service', device: 'phone' }, said: ['motive', 'priority'], vague: ['soon'] },
  { idea: 'Làm giúp anh cái web đặt sân bóng, khách tự chọn giờ, đỡ phải nghe điện thoại suốt.', truth: { audience: 'external', priority: 'ease', motive: 'service', device: 'phone' }, said: ['audience', 'motive'], vague: [] },
  { idea: 'Hồ sơ nhân sự chứa dữ liệu cá nhân nên cần bảo mật, hiện giấy tờ để đầy tủ.', truth: { audience: 'internal', priority: 'safety', motive: 'paper', device: 'desktop' }, said: ['priority', 'motive'], vague: ['secure'] },
  { idea: 'Thư viện trường muốn sinh viên tra cứu sách và gia hạn mà không cần tới quầy.', truth: { audience: 'external', priority: 'ease', motive: 'service', device: 'phone' }, said: ['audience', 'motive'], vague: [] },
];
const NEEDS = ['audience', 'priority', 'motive', 'device'];
const SLOT_TOPICS = ['slot:legacyData', 'slot:integration'];

/** Bộ sinh số giả ngẫu nhiên có hạt giống (mulberry32), để kết quả lặp lại được. */
export function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Khách chọn phương án đúng ý mình; với xác suất `noise` thì bấm nhầm. */
function reply(pending, truth, random, noise) {
  const index = pending.options.findIndex((o) => Object.entries(o.evidence || {}).some(([d, v]) => truth[d] === v));
  const pick = index < 0 || random() < noise ? Math.floor(random() * pending.options.length) : index;
  return { selectedKey: pending.options[pick].key };
}

const discount = (i) => 1 / Math.log2(i + 2);

/**
 * Cho một cách hỏi nói chuyện với một khách.
 * accuracy: tỉ lệ 4 mong muốn đoán đúng. elicited: tỉ lệ điều còn giấu được khơi ra.
 * clarified: tỉ lệ từ mơ hồ đã có mốc cụ thể (null nếu khách không dùng từ mơ hồ).
 * tkqr: như elicited nhưng câu trúng càng sớm càng được nhiều điểm (công thức DCG/IDCG của ReqElicitGym).
 */
export async function interview(advisor, customer, llm, { random, noise = 0.15 }) {
  const session = { rawIdea: customer.idea, document: {} };
  await advisor.begin(session, llm);
  const hidden = new Set([...NEEDS.filter((d) => !customer.said.includes(d)).map((d) => `need:${d}`), ...customer.vague.map((v) => `vague:${v}`), ...SLOT_TOPICS]);
  const hiddenCount = hidden.size;
  const hits = [];
  while (session.needs.pending) {
    hits.push(hidden.delete(session.needs.pending.topic));
    await advisor.answer(session, reply(session.needs.pending, customer.truth, random, noise), llm);
  }
  const dcg = hits.reduce((sum, hit, i) => sum + (hit ? discount(i) : 0), 0);
  const ideal = Array.from({ length: Math.min(hits.length, hiddenCount) }, (_, i) => discount(i)).reduce((a, b) => a + b, 0);
  return {
    questions: hits.length,
    accuracy: NEEDS.filter((d) => session.needs.predict(d).value?.key === customer.truth[d]).length / NEEDS.length,
    elicited: (hiddenCount - hidden.size) / hiddenCount,
    tkqr: ideal ? dcg / ideal : 0,
    clarified: customer.vague.length ? customer.vague.filter((v) => !hidden.has(`vague:${v}`)).length / customer.vague.length : null,
  };
}

export async function evaluate(makeAdvisor, llm, { runs = 100, noise = 0.15, seed = 2026 } = {}) {
  const random = seededRandom(seed);
  const results = [];
  for (let i = 0; i < runs; i += 1) {
    for (const customer of CUSTOMERS) results.push(await interview(makeAdvisor(), customer, llm, { random, noise }));
  }
  const mean = (key) => {
    const known = results.map((r) => r[key]).filter((x) => x !== null);
    return known.reduce((a, b) => a + b, 0) / known.length;
  };
  return Object.fromEntries(['questions', 'accuracy', 'elicited', 'tkqr', 'clarified'].map((key) => [key, mean(key)]));
}

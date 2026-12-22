import assert from 'node:assert/strict';
import test from 'node:test';
import { NeedAdvisor } from '../../src/application/needs/NeedAdvisor.js';
import { ConflictStrategy, CoverageStrategy, InformationGainStrategy, RotatingConductor, VagueTermStrategy } from '../../src/application/needs/QuestionStrategies.js';
import { COVERAGE_WEIGHTS, CONFLICT_QUESTIONS, NEED_QUESTIONS, SLOTS, VAGUE_TERMS } from '../../src/application/needs/questionBank.js';
import { SpecSession, StepPrompt, UserAnswer } from '../../src/domain/entities.js';
import { NEED_CONFLICTS, NeedProfile, NeedStatus, bayesUpdate, entropy, expectedInformationGain, isNeedValue } from '../../src/domain/needs.js';
import { extractSignalsOffline } from '../../src/infrastructure/DemoNeeds.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} khác ${b}`);
const signal = (dimension, value, quote, strength = 'medium') => ({ dimension, value, quote, strength, kind: 'signal' });
const found = (text) => extractSignalsOffline(text).signals.map((s) => `${s.dimension}/${s.value}`);
async function started(rawIdea, advisor = new NeedAdvisor(), llm = new DemoRuleBasedProvider()) {
  const session = new SpecSession({ id: 's', rawIdea });
  await advisor.begin(session, llm);
  return { session, advisor, llm };
}

test('Bayes: tín hiệu khả dĩ gấp 3 lần nâng xác suất 1/3 lên 3/5', () => {
  assert.deepEqual(bayesUpdate([1 / 3, 1 / 3, 1 / 3], [3, 1, 1]).map((p) => Number(p.toFixed(6))), [0.6, 0.2, 0.2]);
});

test('Entropy và Information Gain đúng ở các trường hợp biên', () => {
  near(entropy([0.5, 0.5]), 1);
  near(entropy([1, 0]), 0);
  near(expectedInformationGain([1, 0]), 0);
  near(expectedInformationGain([0.5, 0.5], 1), 1);
  assert.ok(expectedInformationGain([0.5, 0.5]) > expectedInformationGain([0.9, 0.1]));
});

test('Lời xác nhận của khách luôn thắng dự đoán, kể cả khi bằng chứng cũ rất mạnh', () => {
  const profile = new NeedProfile();
  for (const quote of ['a', 'b', 'c']) profile.addEvidence(signal('device', 'phone', quote, 'strong'));
  profile.addEvidence({ dimension: 'device', value: 'desktop', kind: 'confirm', quote: '' });
  assert.equal(profile.predict('device').value.key, 'desktop');
  assert.equal(profile.predict('device').status, NeedStatus.CONFIRMED);
});

test('Đọc lời khách: bắt được ý, bỏ qua câu phủ định, không nhầm từ nằm trong từ khác', () => {
  assert.ok(found('Phụ huynh tự xem điểm trên điện thoại').includes('audience/external'));
  assert.ok(found('Phụ huynh tự xem điểm trên điện thoại').includes('device/phone'));
  assert.deepEqual(found('Tôi không cần bảo mật'), []);
  assert.deepEqual(found('Chỉ cần học hành bình thường'), []);
  assert.ok(found('Phần mềm quản lý kho, chỉ nội bộ dùng'.normalize('NFD')).includes('audience/internal'));
});

test('Ngân hàng câu hỏi chỉ dùng khía cạnh có thật, trọng số cộng lại bằng 1', () => {
  const groups = [Object.values(NEED_QUESTIONS), VAGUE_TERMS, Object.values(SLOTS), Object.values(CONFLICT_QUESTIONS)].flat();
  for (const { options } of groups) {
    assert.ok(options.length >= 2 && options.length <= 3);
    for (const [d, v] of options.flatMap((o) => Object.entries(o.evidence || {}))) assert.ok(isNeedValue(d, v), `${d}/${v}`);
  }
  near(Object.values(COVERAGE_WEIGHTS).reduce((a, b) => a + b, 0), 1);
  assert.deepEqual(NEED_CONFLICTS.map((c) => c.id).sort(), Object.keys(CONFLICT_QUESTIONS).sort());
});

test('Bốn chiến lược mỗi cái bắt đúng tình huống của mình', () => {
  const opposed = new NeedProfile({ evidence: [signal('motive', 'paper', 'Excel'), signal('motive', 'service', 'gọi điện')] });
  assert.equal(new ConflictStrategy().propose(opposed).topic, 'need:motive');

  const vague = new VagueTermStrategy();
  assert.match(vague.propose(new NeedProfile({ statements: ['Cần phần mềm chạy nhanh'] })).question, /“nhanh”/);
  assert.equal(vague.propose(new NeedProfile({ statements: ['Cần chạy nhanh, dưới 2 giây'] })), null);

  assert.equal(new CoverageStrategy().propose(new NeedProfile({ evidence: [signal('audience', 'internal', 'x')] })).topic, 'need:priority');

  const sure = new NeedProfile({ evidence: ['audience/internal', 'priority/speed', 'motive/paper'].map((x) => ({ ...signal(...x.split('/'), 'x'), kind: 'answer' })) });
  assert.equal(new InformationGainStrategy().propose(sure).topic, 'need:device');
});

test('Điều phối luân phiên: chiến lược vừa hỏi nhường lượt, trừ khi không còn ai khác', () => {
  const make = (key) => ({ key, propose: () => ({ strategy: key }) });
  const silent = { key: 'c', propose: () => null };
  const conductor = new RotatingConductor([make('a'), silent, make('b')]);
  assert.equal(conductor.next(new NeedProfile()).strategy, 'a');
  assert.equal(conductor.next(new NeedProfile({ asked: [{ strategy: 'a' }] })).strategy, 'b');
  assert.equal(new RotatingConductor([make('a'), silent]).next(new NeedProfile({ asked: [{ strategy: 'a' }] })).strategy, 'a');
});

test('Hai khách nói khác nhau thì nhận câu hỏi khác nhau, đúng từ của lĩnh vực', async () => {
  const school = await started('Trường em ghi điểm bằng Excel, phụ huynh cứ gọi điện hỏi hoài');
  const shop = await started('Quán nhỏ cần quản lý bán hàng');
  assert.notEqual(school.session.needs.pending.question, shop.session.needs.pending.question);
  assert.match(school.session.needs.pending.question, /điểm và hồ sơ/);
  assert.match(shop.session.needs.pending.question, /cửa hàng/);
});

test('Tư vấn: không hỏi lặp, dừng đúng giới hạn, "chưa chắc" không làm đổi dự đoán', async () => {
  const { session, advisor, llm } = await started('Phần mềm quản lý công việc');
  const before = JSON.stringify(session.needs.predictAll());
  while (session.needs.pending) await advisor.answer(session, { selectedKey: 'UNSURE' }, llm);
  assert.equal(session.needs.asked.length, 4);
  assert.equal(new Set(session.needs.asked.map((a) => a.topic)).size, 4);
  assert.equal(JSON.stringify(session.needs.predictAll()), before);
  await assert.rejects(advisor.answer(session, { selectedKey: 'A' }, llm));
});

test('AI trả dữ liệu bịa: bỏ trích dẫn không có trong lời khách và khía cạnh lạ', async () => {
  const llm = {
    completeStructured: async (task) =>
      task === 'extract_signals'
        ? { signals: [null, signal('device', 'phone', 'khách thích màu xanh'), signal('tính cách', 'nóng nảy', 'quản lý'), signal('motive', 'paper', 'QUẢN LÝ sổ', 'cực mạnh')] }
        : { question: 'Dùng {org}?', options: ['một'] },
  };
  const { session } = await started('Tôi muốn quản lý sổ', new NeedAdvisor(), llm);
  assert.deepEqual(session.needs.evidence.map((e) => [e.dimension, e.strength]), [['motive', 'weak']]);
  assert.doesNotMatch(session.needs.pending.question, /[{}]/);
});

const prompt = () =>
  new StepPrompt({
    stepNumber: 2,
    options: [
      { key: 'A', label: 'Có khách', supports: { audience: 'external' } },
      { key: 'B', label: 'Nội bộ', supports: { audience: 'internal' } },
      { key: 'D', label: 'Khác' },
    ],
    recommendation: { key: 'A', reason: 'Mặc định.' },
  });

test('Đề xuất đổi theo mong muốn của khách; chưa có căn cứ thì giữ nguyên', () => {
  const advisor = new NeedAdvisor();
  const original = prompt();
  assert.equal(advisor.advise(original, new NeedProfile()), original);
  const advised = advisor.advise(original, new NeedProfile({ evidence: [signal('audience', 'internal', 'nội bộ', 'strong')] }));
  assert.equal(advised.recommendation.key, 'B');
  assert.match(advised.recommendation.reason, /chỉ người trong tổ chức/);
  assert.equal(original.recommendation.key, 'A');
});

test('Bấm theo đề xuất không làm dự đoán tự củng cố; chọn khác đề xuất mới là tín hiệu', async () => {
  const { session, advisor, llm } = await started('Phần mềm quản lý công việc');
  await advisor.learnFromChoice(session, prompt(), new UserAnswer({ selectedKey: 'A' }), llm);
  assert.equal(session.needs.evidence.length, 0);
  await advisor.learnFromChoice(session, prompt(), new UserAnswer({ selectedKey: 'B' }), llm);
  assert.equal(session.needs.predict('audience').distribution[0] > 0.5, true);
});

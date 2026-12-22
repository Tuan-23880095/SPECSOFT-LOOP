import assert from 'node:assert/strict';
import test from 'node:test';
import { NeedAdvisor } from '../../src/application/needs/NeedAdvisor.js';
import { CoverageStrategy, InformationGainStrategy, RotatingConductor } from '../../src/application/needs/QuestionStrategies.js';
import { NEED_QUESTIONS } from '../../src/application/needs/questionBank.js';
import { IQuestionStrategy } from '../../src/domain/contracts.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';
import { evaluate } from './simulated_customers.js';

/** Đối chứng: bộ câu hỏi soạn sẵn, hỏi theo thứ tự bất kể khách đã nói gì. */
class FixedOrderStrategy extends IQuestionStrategy {
  get key() {
    return 'fixed';
  }
  propose(profile) {
    const dimension = Object.keys(NEED_QUESTIONS).find((d) => !profile.wasAsked(`need:${d}`));
    return dimension ? { strategy: 'fixed', topic: `need:${dimension}`, label: dimension, why: '', ...NEED_QUESTIONS[dimension] } : null;
  }
}

const METHODS = {
  'Không hỏi': () => ({ next: () => null }),
  'Hỏi theo thứ tự cố định': () => new RotatingConductor([new FixedOrderStrategy()]),
  'Chỉ Information Gain': () => new RotatingConductor([new InformationGainStrategy()]),
  'Chỉ độ phủ': () => new RotatingConductor([new CoverageStrategy()]),
  'Luân phiên 4 cách': () => new RotatingConductor(),
};

const run = (name, maxQuestions, options) =>
  evaluate(() => new NeedAdvisor({ conductor: METHODS[name](), maxQuestions }), new DemoRuleBasedProvider(), options);

test('Khách giả lập: luân phiên hơn bộ câu cố định và làm rõ được từ mơ hồ', async (t) => {
  const table = {};
  for (const budget of [2, 4]) {
    for (const name of Object.keys(METHODS)) {
      const r = await run(name, budget);
      table[`${name}/${budget}`] = r;
      const pct = (x) => `${(x * 100).toFixed(1)}%`;
      t.diagnostic(`tối đa ${budget} câu | ${name} | hỏi ${r.questions.toFixed(2)} | đoán đúng ${pct(r.accuracy)} | khơi ra ${pct(r.elicited)} | TKQR ${r.tkqr.toFixed(3)} | rõ từ mơ hồ ${pct(r.clarified)}`);
    }
  }
  const at = (name, budget) => table[`${name}/${budget}`];
  assert.ok(at('Luân phiên 4 cách', 2).accuracy > at('Hỏi theo thứ tự cố định', 2).accuracy);
  assert.ok(at('Luân phiên 4 cách', 4).elicited > at('Hỏi theo thứ tự cố định', 4).elicited);
  assert.ok(at('Luân phiên 4 cách', 4).clarified > at('Chỉ độ phủ', 4).clarified);
});

test('Kết quả giả lập lặp lại được với cùng hạt giống', async () => {
  const options = { runs: 3, seed: 7 };
  assert.deepEqual(await run('Luân phiên 4 cách', 4, options), await run('Luân phiên 4 cách', 4, options));
});

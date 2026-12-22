import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../src/application/EventBus.js';
import { JudgeRegistry, RequirementJudge } from '../../src/application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../../src/application/SpecLoopOrchestrator.js';
import { StepFactory } from '../../src/application/steps/StepHandlers.js';
import { SpecDocument, UserAnswer } from '../../src/domain/entities.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../../src/infrastructure/MarkdownExporter.js';
import { LocalStorageSpecRepository } from '../../src/infrastructure/Repositories.js';

test('Từ lời khách đến đặc tả: tư vấn, sửa dự đoán, tải lại trang, xuất bản', async (t) => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  t.after(() => delete globalThis.localStorage);
  const build = () =>
    new SpecLoopOrchestrator({
      repository: new LocalStorageSpecRepository(),
      llmProvider: new DemoRuleBasedProvider(),
      stepFactory: new StepFactory(),
      judgeRegistry: new JudgeRegistry(),
      eventBus: new EventBus(),
      exporter: new MarkdownExporter(),
    });
  const { session } = await build().startSession('Chuỗi cửa hàng cần quản lý kho, chạy nhanh, chỉ nội bộ xem');
  const { id } = session;

  // Mỗi thao tác dùng một orchestrator mới, giống như người dùng tải lại trang.
  await build().confirmNeed(id, { dimension: 'device', value: 'desktop' }, { understanding: 'Khách đã sửa phần này' });
  let state = await build().getSession(id);
  assert.equal(state.document.understanding, 'Khách đã sửa phần này');
  while (state.needs.pending) ({ session: state } = await build().answerConsult(id, { selectedKey: 'A' }));
  assert.equal(state.needs.asked.length, 4);

  const orchestrator = build();
  let prompt = await orchestrator.getCurrentPrompt(id);
  assert.equal(prompt.recommendation.key, 'B', 'chuỗi cửa hàng phải được gợi ý phạm vi nhiều tổ chức');
  const extraAnswers = { specPurpose: { selectedKey: 'B' }, missingInfoPolicy: { selectedKey: 'B' } };
  ({ session: state, nextPrompt: prompt } = await orchestrator.submitAnswer(id, new UserAnswer({ selectedKey: 'B', extraAnswers })));
  assert.equal(state.decisions.filter((d) => d.stepNumber === 1).length, 3 + 4);
  assert.equal(prompt.recommendation.key, 'B', 'chỉ nội bộ xem thì không gợi ý mở cho khách hàng');

  for (let step = 2; step <= 8; step += 1) ({ session: state } = await orchestrator.submitAnswer(id, new UserAnswer({ selectedKey: 'B' })));
  const { markdown } = await orchestrator.finalizeSpec(id);
  assert.match(markdown, /Khách đã xác nhận:\*\*\n- \*\*Nơi sử dụng chính:\*\* Trên máy tính/);
  assert.match(markdown, /Khách đã nói rõ:/);
  assert.match(markdown, /Hệ thống dự đoán, cần khách xác nhận:/);
});

test('Requirement Judge nêu mâu thuẫn trong mong muốn, và thôi nêu khi khách đã làm rõ', async () => {
  const customerNeeds = [
    { dimension: 'priority', label: 'Ưu tiên', value: 'safety', text: '', confirmed: true, quotes: [] },
    { dimension: 'change', label: 'Sửa', value: 'free', text: '', confirmed: true, quotes: [] },
  ];
  const ids = async (extra) => (await new RequirementJudge().evaluate(new SpecDocument({ customerNeeds, ...extra }), new DemoRuleBasedProvider())).map((i) => i.id);
  assert.ok((await ids({})).includes('REQ-MT-safety-free'));
  assert.ok(!(await ids({ clarifications: [{ topic: 'conflict:safety-free', label: '', text: '' }] })).includes('REQ-MT-safety-free'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../src/application/EventBus.js';
import { IdeaAnalyzer } from '../../src/application/IdeaAnalyzer.js';
import { JudgeRegistry } from '../../src/application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../../src/application/SpecLoopOrchestrator.js';
import { StepFactory } from '../../src/application/steps/StepHandlers.js';
import { SpecSession, UserAnswer } from '../../src/domain/entities.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../../src/infrastructure/MarkdownExporter.js';
import { InMemorySpecRepository, LocalStorageSpecRepository } from '../../src/infrastructure/Repositories.js';

const IDEA = 'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.';

function build(repository = new InMemorySpecRepository()) {
  return new SpecLoopOrchestrator({
    repository,
    llmProvider: new DemoRuleBasedProvider(),
    stepFactory: new StepFactory(),
    judgeRegistry: new JudgeRegistry(),
    eventBus: new EventBus(),
    exporter: new MarkdownExporter(),
  });
}

const firstAnswer = () =>
  new UserAnswer({
    selectedKey: 'A',
    understanding: 'Cách hiểu đã được người dùng sửa.',
    extraAnswers: {
      specPurpose: { selectedKey: 'B' },
      missingInfoPolicy: { selectedKey: 'D', customText: 'Hỏi qua email' },
    },
  });

test('IdeaAnalyzer: Demo Mode nói lại ý tưởng, nêu vấn đề và chủ đề', async () => {
  const analysis = await new IdeaAnalyzer().analyze(IDEA, new DemoRuleBasedProvider());
  assert.match(analysis.summary, /bạn muốn xây dựng phần mềm quản lý học sinh cấp 3\./);
  assert.equal(analysis.problems.length, 3);
  assert.ok(analysis.topics.includes('Giáo dục'));
});

test('IdeaAnalyzer: chuẩn hóa dữ liệu hỏng từ LLM thay vì làm vỡ giao diện', async () => {
  const brokenLlm = { completeStructured: async () => ({ summary: 5, problems: 'x', confidence: 'rất cao', topics: [null, 'AI'] }) };
  const analysis = await new IdeaAnalyzer().analyze('Ý tưởng bất kỳ', brokenLlm);
  assert.deepEqual({ ...analysis }, { summary: 'Ý tưởng bất kỳ', problems: [], confidence: 'MEDIUM', topics: ['AI'] });
});

test('Bước 1: lưu phần hiểu đã sửa và ghi đủ ba quyết định vào Decision Trace', async () => {
  const orchestrator = build();
  const { session, prompt } = await orchestrator.startSession(IDEA);
  assert.equal(prompt.extraQuestions.length, 2);
  const result = await orchestrator.submitAnswer(session.id, firstAnswer());
  const { document, decisions } = result.session;
  assert.equal(document.understanding, 'Cách hiểu đã được người dùng sửa.');
  assert.equal(document.specPurpose, 'Triển khai thật');
  assert.equal(document.missingInfoPolicy, 'Hỏi qua email');
  assert.deepEqual(decisions.map((d) => d.stepNumber), [1, 1, 1]);
  assert.match(new MarkdownExporter().export(result.session), /Hỏi qua email/);
});

test('Phân tích lại ở bước 1 dùng lại phiên; đã qua bước 1 thì mở phiên mới', async () => {
  const orchestrator = build();
  const { session } = await orchestrator.startSession(IDEA);
  const again = await orchestrator.startSession('Ứng dụng đặt lịch phòng khám', { reuseSessionId: session.id });
  assert.equal(again.session.id, session.id);
  assert.equal((await orchestrator.listSessions()).length, 1);

  await orchestrator.submitAnswer(session.id, firstAnswer());
  const other = await orchestrator.startSession(IDEA, { reuseSessionId: session.id });
  assert.notEqual(other.session.id, session.id);
  assert.equal((await orchestrator.listSessions()).length, 2);
});

test('Lịch sử phiên bản: ảnh chụp cũ không đổi khi đặc tả đổi tiếp', async () => {
  const orchestrator = build();
  const { session } = await orchestrator.startSession(IDEA);
  await orchestrator.submitAnswer(session.id, firstAnswer());
  const { session: current } = await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  assert.deepEqual(current.versions.map((v) => v.number), [1, 2]);
  const first = current.atVersion(1);
  assert.equal(first.document.actors.length, 0);
  assert.equal(first.decisions.length, 3);
  assert.equal(current.document.actors.length, 4);
});

test('LocalStorageSpecRepository giữ nguyên phân tích và phiên bản sau khi tải lại', async (t) => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  t.after(() => delete globalThis.localStorage);
  const orchestrator = build(new LocalStorageSpecRepository());
  const { session } = await orchestrator.startSession(IDEA);
  await orchestrator.submitAnswer(session.id, firstAnswer());
  const loaded = await new LocalStorageSpecRepository().findById(session.id);
  assert.equal(loaded.analysis.topics[0], 'Giáo dục');
  assert.equal(loaded.versions.length, 1);
  assert.equal(loaded.versions[0].document.specPurpose, 'Triển khai thật');
});

test('Bước 2 đến 6 của Demo Mode có đủ đối sánh cho phương án A, B, C và một đề xuất', async () => {
  for (const idea of [IDEA, 'Ứng dụng ghi chép công việc nhóm']) {
    const llm = new DemoRuleBasedProvider();
    for (let step = 2; step <= 6; step += 1) {
      const prompt = await llm.completeStructured(`step_${step}_prompt`, { rawIdea: idea });
      for (const option of prompt.options.slice(0, 3)) {
        assert.ok(option.fit && option.pros && option.cons, `bước ${step}, phương án ${option.key}`);
      }
      assert.ok(prompt.options.some((o) => o.key === prompt.recommendation.key));
    }
  }
});

test('Vấn đề trùng mã hoặc thiếu mã vẫn được xử lý riêng từng cái', () => {
  const session = new SpecSession({ id: 's', rawIdea: 'x' });
  session.setJudgeIssues([{ id: 'REQ-02' }, { id: 'REQ-02' }, {}, {}]);
  assert.deepEqual(session.judgeIssues.map((i) => i.id), ['REQ-02', 'REQ-02-2', 'AI', 'AI-2']);
  session.resolveIssue('REQ-02-2');
  assert.deepEqual(session.judgeIssues.map((i) => i.status), ['OPEN', 'RESOLVED', 'OPEN', 'OPEN']);
});

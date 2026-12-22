import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../src/application/EventBus.js';
import { JudgeRegistry } from '../../src/application/judges/AIJudges.js';
import { SpecLoopOrchestrator } from '../../src/application/SpecLoopOrchestrator.js';
import { StepFactory } from '../../src/application/steps/StepHandlers.js';
import { SessionStatus, UserAnswer } from '../../src/domain/entities.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';
import { MarkdownExporter } from '../../src/infrastructure/MarkdownExporter.js';
import { InMemorySpecRepository } from '../../src/infrastructure/Repositories.js';

test('Integration: Chạy trọn vẹn quy trình 8 bước + 5 AI Judge cho bài toán Quản lý học sinh cấp 3', async () => {
  const orchestrator = new SpecLoopOrchestrator({
    repository: new InMemorySpecRepository(),
    llmProvider: new DemoRuleBasedProvider(),
    stepFactory: new StepFactory(),
    judgeRegistry: new JudgeRegistry(),
    eventBus: new EventBus(),
    exporter: new MarkdownExporter(),
  });

  const { session, prompt: p1 } = await orchestrator.startSession(
    'Tôi muốn xây dựng phần mềm quản lý học sinh cấp 3.'
  );
  assert.equal(p1.stepNumber, 1);

  // Bước 1 -> Bước 6: chọn các phương án chuẩn (Bước 4 chọn B để cập nhật quy tắc phê duyệt)
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  const r4 = await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'B' }));

  assert.equal(r4.session.document.businessRules[0].id, 'BR-01');
  assert.match(r4.session.document.businessRules[0].statement, /ban giám hiệu phê duyệt/i);

  // Bước 5 & 6
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));

  // Bước 7: chạy 5 AI Judge
  const judgeRes = await orchestrator.runJudges(session.id);
  assert.equal(judgeRes.session.judgeRounds, 1);
  assert.equal(judgeRes.issues.length, 0); // Cấu hình chuẩn không có lỗi mở

  // Hoàn tất Bước 7 & 8
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  await orchestrator.submitAnswer(session.id, new UserAnswer({ selectedKey: 'A' }));
  const { session: finalSession, markdown } = await orchestrator.finalizeSpec(session.id);

  assert.equal(finalSession.status, SessionStatus.FINALIZED);
  assert.match(markdown, /BẢN ĐẶC TẢ PHẦN MỀM/);
  assert.match(markdown, /BR-01/);
  assert.match(markdown, /Decision Trace/);
});

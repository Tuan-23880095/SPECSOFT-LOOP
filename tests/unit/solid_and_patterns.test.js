import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../src/application/EventBus.js';
import { JudgeRegistry } from '../../src/application/judges/AIJudges.js';
import { StepFactory } from '../../src/application/steps/StepHandlers.js';
import { IAIJudge } from '../../src/domain/contracts.js';
import { JudgeIssue, SpecDocument } from '../../src/domain/entities.js';
import { DemoRuleBasedProvider, LLMProviderFactory } from '../../src/infrastructure/LLMProviders.js';

test('StepFactory cung cấp đủ 8 bước theo thứ tự', () => {
  const factory = new StepFactory();
  const steps = factory.listSteps();
  assert.equal(steps.length, 8);
  assert.equal(steps[0].stepTitle, 'Làm rõ ý tưởng');
  assert.equal(steps[7].stepTitle, 'Hoàn thiện');
});

test('Open/Closed Principle: JudgeRegistry cho phép mở rộng thêm Judge thứ 6 không cần sửa Orchestrator', async () => {
  class PerformanceJudge extends IAIJudge {
    get judgeName() {
      return 'Performance Judge';
    }
    get focusArea() {
      return 'Kiểm tra hiệu năng';
    }
    async evaluate() {
      return [
        new JudgeIssue({
          id: 'PERF-01',
          judgeName: this.judgeName,
          severity: 'LOW',
          targetRef: 'NFR',
          description: 'Cần bổ sung chỉ số SLA phản hồi.',
          suggestion: 'Đặt mục tiêu p95 < 500ms.',
        }),
      ];
    }
  }

  const registry = new JudgeRegistry();
  assert.equal(registry.getAll().length, 5);
  registry.register(new PerformanceJudge());
  assert.equal(registry.getAll().length, 6);

  const issues = await registry.getAll()[5].evaluate(new SpecDocument(), new DemoRuleBasedProvider());
  assert.equal(issues[0].id, 'PERF-01');
});

test('Observer Pattern: EventBus phát sự kiện tới đúng subscriber', () => {
  const bus = new EventBus();
  let received = null;
  const unsub = bus.subscribe('spec:updated', (payload) => {
    received = payload;
  });
  bus.publish('spec:updated', { stepCompleted: 4 });
  assert.deepEqual(received, { stepCompleted: 4 });
  unsub();
  bus.publish('spec:updated', { stepCompleted: 5 });
  assert.deepEqual(received, { stepCompleted: 4 });
});

test('Factory Pattern: LLMProviderFactory tạo đúng provider theo cấu hình', () => {
  const demo = LLMProviderFactory.create({ type: 'demo' });
  assert.match(demo.providerName, /Demo Mode/);
  const gemini = LLMProviderFactory.create({ type: 'gemini', apiKey: '' });
  assert.match(gemini.providerName, /Gemini/);
});

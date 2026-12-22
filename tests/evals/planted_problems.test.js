import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ArchitectureJudge,
  FeasibilityJudge,
  RequirementJudge,
  SecurityJudge,
  TestingJudge,
} from '../../src/application/judges/AIJudges.js';
import { SpecDocument } from '../../src/domain/entities.js';
import { DemoRuleBasedProvider } from '../../src/infrastructure/LLMProviders.js';

const llm = new DemoRuleBasedProvider();

test('Eval - RequirementJudge bắt lỗi thiếu Scope, Actors và Business Rules', async () => {
  const badDoc = new SpecDocument({ rawIdea: 'App bất kỳ', scope: '', actors: ['Admin'], businessRules: [] });
  const issues = await new RequirementJudge().evaluate(badDoc, llm);
  const ids = issues.map((i) => i.id);
  assert.ok(ids.includes('REQ-01'));
  assert.ok(ids.includes('REQ-02'));
  assert.ok(ids.includes('REQ-03'));
});

test('Eval - ArchitectureJudge bắt lỗi chọn Microservices cho quy mô 1 trường nhỏ', async () => {
  const badDoc = new SpecDocument({
    scope: 'Quản lý một trường THPT duy nhất',
    architectureChoice: 'Microservices',
  });
  const issues = await new ArchitectureJudge().evaluate(badDoc, llm);
  assert.ok(issues.some((i) => i.id === 'ARCH-02' && i.severity === 'HIGH'));
});

test('Eval - SecurityJudge bắt lỗi cho phép sửa điểm tự do bất cứ lúc nào', async () => {
  const badDoc = new SpecDocument({
    businessRules: [
      { id: 'BR-01', title: 'Sửa điểm', statement: 'Giáo viên được sửa bất cứ lúc nào không cần duyệt.', sourceStep: 4 },
    ],
  });
  const issues = await new SecurityJudge().evaluate(badDoc, llm);
  assert.ok(issues.some((i) => i.id === 'SEC-01' && i.severity === 'HIGH'));
  assert.ok(issues.some((i) => i.id === 'SEC-02'));
});

test('Eval - TestingJudge bắt lỗi Use Case thiếu Acceptance Criteria', async () => {
  const badDoc = new SpecDocument({
    useCases: [{ id: 'UC-01', name: 'Nhập điểm', actor: 'Giáo viên', trigger: 'Click', mainFlow: 'Lưu', acceptanceCriteria: [] }],
  });
  const issues = await new TestingJudge().evaluate(badDoc, llm);
  assert.ok(issues.some((i) => i.id === 'TEST-02'));
});

test('Eval - FeasibilityJudge bắt lỗi thiếu giải pháp lưu trữ và quá tải tính năng (>10)', async () => {
  const badDoc = new SpecDocument({
    dataStorageChoice: '',
    features: Array.from({ length: 12 }, (_, i) => `Tính năng ${i + 1}`),
  });
  const issues = await new FeasibilityJudge().evaluate(badDoc, llm);
  const ids = issues.map((i) => i.id);
  assert.ok(ids.includes('FEAS-01'));
  assert.ok(ids.includes('FEAS-02'));
});

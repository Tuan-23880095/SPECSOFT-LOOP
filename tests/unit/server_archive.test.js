import assert from 'node:assert/strict';
import test from 'node:test';
import { SpecSession } from '../../src/domain/entities.js';
import { ArchivedSpecRepository, InMemorySpecRepository } from '../../src/infrastructure/Repositories.js';
import { ServerProjectArchive } from '../../src/infrastructure/ServerProjectArchive.js';

const session = (step) => new SpecSession({ id: 'spec-1', rawIdea: 'x', currentStep: step });

test('Máy chủ hỏng hoặc chậm thì người dùng vẫn lưu và mở lại được', async (t) => {
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const slow = new ArchivedSpecRepository(new InMemorySpecRepository(), new ServerProjectArchive());
  await slow.save(session(2));
  assert.equal((await slow.findById('spec-1')).currentStep, 2);

  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });
  await new ServerProjectArchive().send(session(2));
});

test('Các bản được gửi lần lượt, đúng nội dung lúc lưu', async (t) => {
  const steps = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const { currentStep } = JSON.parse(init.body);
    await new Promise((r) => setTimeout(r, currentStep === 1 ? 20 : 0));
    steps.push(currentStep);
  });
  const archive = new ServerProjectArchive();
  const s = session(1);
  archive.send(s);
  s.currentStep = 2;
  await archive.send(s);
  assert.deepEqual(steps, [1, 2]);
});

test('Xem lịch sử: mã nằm ở header, sai mã thì báo rõ', async (t) => {
  const calls = [];
  const reply = (status, data) => async (url, init) => {
    calls.push({ url, init });
    return { ok: status === 200, status, json: async () => data };
  };
  const archive = new ServerProjectArchive();
  t.mock.method(globalThis, 'fetch', reply(200, { projects: [{ id: 'spec-1' }] }));
  assert.equal((await archive.list('ma-chu-trang')).length, 1);
  assert.equal(calls[0].init.headers['X-Owner-Code'], 'ma-chu-trang');
  assert.ok(!calls[0].url.includes('ma-chu-trang'));

  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', reply(401, { error: 'owner_code' }));
  await assert.rejects(archive.list('sai'), /Mã chủ trang không đúng/);
  await assert.rejects(archive.list('mã có dấu'), /Mã chủ trang không đúng/);
});

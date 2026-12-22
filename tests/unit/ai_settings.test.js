import test from 'node:test';
import assert from 'node:assert/strict';
import { AiSettingsStore } from '../../src/infrastructure/AiSettingsStore.js';
import { hasExpectedShape, LLMProviderFactory } from '../../src/infrastructure/LLMProviders.js';

const fakeStorage = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map };
};
const setup = () => {
  const local = fakeStorage();
  let session = fakeStorage();
  const open = () => new AiSettingsStore({ persistent: () => local, temporary: () => session });
  return { local, open, closeTab: () => (session = fakeStorage()) };
};
const mockFetch = (t, respond) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    return respond();
  });
  return calls;
};
const geminiReply = (json) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }) });

test('Key được nhớ sau khi đóng thẻ chỉ khi người dùng chọn nhớ', () => {
  const { open, closeTab, local } = setup();
  open().save({ type: 'gemini', remember: false, keys: { gemini: 'k1' } });
  assert.equal(open().load().keys.gemini, 'k1');
  assert.equal(local.map.size, 0);
  closeTab();
  assert.deepEqual(open().load(), { type: 'demo', remember: false, keys: {} });

  open().save({ type: 'gemini', remember: true, keys: { gemini: 'k1' } });
  closeTab();
  assert.deepEqual(open().load(), { type: 'gemini', remember: true, keys: { gemini: 'k1' } });
});

test('Bỏ chọn nhớ thì key không còn trong nơi lưu lâu dài', () => {
  const { open, local } = setup();
  open().save({ type: 'gemini', remember: true, keys: { gemini: 'k1' } });
  open().save({ type: 'gemini', remember: false, keys: { gemini: 'k1' } });
  assert.equal(local.map.size, 0);
});

test('Trình duyệt chặn lưu hoặc dữ liệu hỏng thì vẫn mở được ở Demo', () => {
  const blocked = () => {
    throw new Error('SecurityError');
  };
  const store = new AiSettingsStore({ persistent: blocked, temporary: blocked });
  assert.equal(store.save({ type: 'gemini', remember: true, keys: {} }), false);
  assert.equal(store.load().type, 'demo');
});

test('Gemini gửi key trong header, không để key trong địa chỉ', async (t) => {
  const calls = mockFetch(t, () => geminiReply({ actors: ['Giáo viên'] }));
  const gemini = LLMProviderFactory.create({ type: 'gemini', apiKey: 'bi-mat' });
  const res = await gemini.completeStructured('step_2_apply', { chosen: 'x' });
  assert.deepEqual(res, { actors: ['Giáo viên'] });
  assert.ok(!calls[0].url.includes('bi-mat'));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'bi-mat');
});

test('AI hỏng thì dùng Demo và báo lý do, không để lộ key', async (t) => {
  const cases = [
    [() => ({ ok: false, status: 400 }), /API key không đúng/],
    [() => ({ ok: false, status: 404 }), /không tìm thấy mô hình/],
    [() => geminiReply({ actors: [{ name: 'sai kiểu' }] }), /không đúng khuôn/],
    [() => { throw new TypeError('Failed to fetch'); }, /không kết nối được/],
  ];
  for (const [respond, expected] of cases) {
    const reasons = [];
    mockFetch(t, respond);
    const gemini = LLMProviderFactory.create({ type: 'gemini', apiKey: 'bi-mat', onFallback: (r) => reasons.push(r) });
    const res = await gemini.completeStructured('step_2_apply', { chosen: 'Admin, Khách' });
    assert.deepEqual(res.actors, ['Admin', 'Khách']);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], expected);
    assert.ok(!reasons[0].includes('bi-mat'));
    t.mock.restoreAll();
  }
});

test('Gemini dùng chung chỉ gửi mã truy cập tới máy chủ của web', async (t) => {
  const calls = mockFetch(t, () => ({ ok: true, json: async () => ({ text: '{"actors":["Giáo viên"]}' }) }));
  const shared = LLMProviderFactory.create({ type: 'server', apiKey: 'ma-truy-cap' });
  assert.deepEqual(await shared.completeStructured('step_2_apply', { chosen: 'x' }), { actors: ['Giáo viên'] });
  assert.equal(calls[0].url, './api/gemini.php');
  assert.equal(calls[0].init.headers['X-Access-Code'], 'ma-truy-cap');
  assert.match(JSON.parse(calls[0].init.body).prompt, /^Bạn là hệ thống SPECSOFT LOOP\. Nhiệm vụ: step_2_apply\.\n/);
});

test('Gemini dùng chung hỏng thì dùng Demo và nói đúng lý do', async (t) => {
  const failure = (status, error) => () => ({ ok: false, status, json: async () => ({ error }) });
  const cases = [
    ['ma-truy-cap', failure(401, 'access_code'), /mã truy cập không đúng/],
    ['ma-truy-cap', failure(429, 'daily_limit'), /hết lượt dùng chung/],
    ['ma-truy-cap', failure(502, 'gemini_rejected'), /không chấp nhận API key trên máy chủ/],
    ['ma-truy-cap', () => ({ ok: false, status: 500, json: async () => { throw new SyntaxError(); } }), /báo lỗi 500/],
    ['mã có dấu', failure(500), /mã truy cập không đúng/],
    ['', failure(500), /chưa nhập mã truy cập/],
  ];
  for (const [apiKey, respond, expected] of cases) {
    const reasons = [];
    mockFetch(t, respond);
    const shared = LLMProviderFactory.create({ type: 'server', apiKey, onFallback: (r) => reasons.push(r) });
    assert.deepEqual((await shared.completeStructured('step_2_apply', { chosen: 'Admin, Khách' })).actors, ['Admin', 'Khách']);
    assert.match(reasons.join(), expected);
    t.mock.restoreAll();
  }
});

test('AI trả lời sai khuôn thì hỏi lại một lần, lỗi khác thì không', async (t) => {
  // Gemini thật từng chèn một chữ lạ vào giữa JSON ở bước 6.
  const broken = { ok: true, json: async () => ({ text: '{"actors":["Giáo viên"]幻}' }) };
  const good = { ok: true, json: async () => ({ text: '{"actors":["Giáo viên"]}' }) };
  const denied = { ok: false, status: 429, json: async () => ({ error: 'daily_limit' }) };
  const ask = async (replies) => {
    const reasons = [];
    const calls = mockFetch(t, () => replies.shift());
    const llm = LLMProviderFactory.create({ type: 'server', apiKey: 'ma-truy-cap', onFallback: (r) => reasons.push(r) });
    const { actors } = await llm.completeStructured('step_2_apply', { chosen: 'Demo' });
    t.mock.restoreAll();
    return { actors, calls: calls.length, reasons };
  };
  assert.deepEqual(await ask([broken, good]), { actors: ['Giáo viên'], calls: 2, reasons: [] });
  assert.deepEqual(await ask([broken, broken]), { actors: ['Demo'], calls: 2, reasons: ['AI trả lời không đúng khuôn'] });
  assert.deepEqual(await ask([denied]), { actors: ['Demo'], calls: 1, reasons: ['đã hết lượt dùng chung của hôm nay'] });
});

test('Chưa có key thì không gọi mạng', async (t) => {
  const calls = mockFetch(t, () => geminiReply({}));
  for (const type of ['gemini', 'openai']) {
    const reasons = [];
    await LLMProviderFactory.create({ type, onFallback: (r) => reasons.push(r) }).completeStructured('step_3_apply', { chosen: 'A' });
    assert.match(reasons[0], /chưa nhập API key/);
  }
  assert.equal(calls.length, 0);
});

test('Kết quả của Demo luôn đúng khuôn mà AI thật phải theo', async () => {
  const demo = LLMProviderFactory.create({ type: 'demo' });
  const document = { actors: ['Admin'], features: ['Báo cáo'] };
  for (let n = 1; n <= 8; n++) {
    const tasks = n < 8 ? [`step_${n}_prompt`, `step_${n}_apply`] : ['step_8_prompt'];
    for (const task of tasks) {
      const res = await demo.completeStructured(task, { rawIdea: 'Bán hàng', chosen: 'A + B', document });
      assert.ok(hasExpectedShape(task, res), task);
    }
  }
});

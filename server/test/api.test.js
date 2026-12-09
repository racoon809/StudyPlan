// HTTP 계층: 실제 서버를 임시 포트로 띄워 /api/parse, /api/plan 호출 (mock 모드)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createApp } from '../src/app.js';
import { loadDemo } from './helpers.js';

let server; let base;
before(async () => {
  process.env.LLM_LOG_FILE = path.join(os.tmpdir(), `studyplan-api-${process.pid}.jsonl`);
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = async (url, body, raw = false) => {
  const res = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw ? body : JSON.stringify(body) });
  return { http: res.status, body: await res.json() };
};
const demo = loadDemo('demo-tasks.json');
const text = fs.readFileSync(new URL('../../data/demo-input.txt', import.meta.url), 'utf8');

test('POST /api/parse: 5개 과제, 코드블록 경고, 원문에 없는 시간(HCI 8시간)에 환각 경고', async () => {
  const { http, body } = await post('/api/parse', { text, today: '2026-11-24', options: { mode: 'mock' } });
  assert.equal(http, 200);
  assert.equal(body.tasks.length, 5);
  assert.deepEqual(body.tasks.map((t) => t.id), ['t1', 't2', 't3', 't4', 't5']);
  const msgs = body.warnings.map((w) => `${w.taskId ?? '*'} ${w.message}`);
  assert.ok(msgs.some((m) => /FENCED_JSON/.test(m)));
  assert.ok(msgs.some((m) => /^t3 원문에 '8시간'이 없습니다/.test(m)), msgs.join('\n'));
  assert.ok(!msgs.some((m) => /^t1 원문에/.test(m)), '원문에 있는 6시간은 경고 없음');
  assert.equal(body.tasks[0].importance, 3, 'null 중요도는 기본값 3');
  // 파싱 결과를 그대로 계획에 넣으면 mock 계획과 이어져야 함 (2D 에서 발견한 taskId 어긋남 회귀 방지)
  const plan = await post('/api/plan', { tasks: body.tasks, settings: demo.settings, options: { mode: 'mock', mock: 'retry-pass' } });
  assert.equal(plan.body.status, 'PASSED');
});

test('POST /api/parse: 빈 문장 → 400', async () => {
  const { http, body } = await post('/api/parse', { text: '  ', today: '2026-11-24' });
  assert.equal(http, 400);
  assert.equal(body.status, 'INVALID_INPUT');
});

test('POST /api/plan: 상태별 HTTP 코드', async () => {
  const cases = [
    [{ ...demo, options: { mode: 'mock' } }, 200, 'PASSED'],
    [{ ...demo, options: { mode: 'mock', mock: 'always-fail' } }, 200, 'FAILED_MAX_RETRIES'],
    [{ ...loadDemo('demo-infeasible.json'), options: { mode: 'mock' } }, 200, 'INFEASIBLE'],
    [{ ...demo, options: { mode: 'mock', mock: 'llm-error' } }, 502, 'LLM_ERROR'],
    [{ tasks: [], settings: demo.settings }, 400, 'INVALID_INPUT'],
  ];
  for (const [body, http, status] of cases) {
    const r = await post('/api/plan', body);
    assert.equal(r.http, http, status);
    assert.equal(r.body.status, status);
  }
});

test('POST /api/plan: 허용되지 않은 옵션은 무시 (예: temperature 조작)', async () => {
  const { body } = await post('/api/plan', { ...demo, options: { mode: 'mock', temperature: 2 } });
  assert.equal(body.status, 'PASSED');
});

test('깨진 JSON 본문 → 400 INVALID_INPUT', async () => {
  const { http, body } = await post('/api/plan', '{"tasks": [', true);
  assert.equal(http, 400);
  assert.equal(body.status, 'INVALID_INPUT');
});

test('POST /api/check: AI 없이 FEASIBLE / INFEASIBLE / INVALID_INPUT', async () => {
  assert.equal((await post('/api/check', demo)).body.status, 'FEASIBLE');
  const inf = (await post('/api/check', loadDemo('demo-infeasible.json'))).body;
  assert.equal(inf.status, 'INFEASIBLE');
  assert.equal(inf.shortages[0].shortage, 2);
  const bad = (await post('/api/check', { tasks: [{ ...demo.tasks[0], estimatedHours: null }], settings: demo.settings })).body;
  assert.equal(bad.status, 'INVALID_INPUT');
  assert.equal(bad.errors[0].field, 'tasks[0].estimatedHours');
});

test('POST /api/plan: replay 모드 요청을 받아 llm 으로 전달 (캐시 없고 키 없음 → LLM_ERROR 로 안전하게 실패)', async () => {
  // [보완] 서버가 replay 이상일 때만 브라우저의 replay 요청을 받는다 → 이 테스트에서만 서버 모드를 replay 로
  const saved = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  const savedMode = process.env.LLM_MODE; process.env.LLM_MODE = 'replay';
  const { http, body } = await post('/api/plan', { ...demo, options: { mode: 'replay', promptVersion: 'v2' } });
  if (saved) process.env.GEMINI_API_KEY = saved;
  if (savedMode === undefined) delete process.env.LLM_MODE; else process.env.LLM_MODE = savedMode;
  assert.equal(body.status, 'LLM_ERROR');
  assert.equal(http, 502);
  assert.match(body.message, /GEMINI_API_KEY/);
});

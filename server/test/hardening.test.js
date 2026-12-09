// [보완 2026-12] 제출 전 점검에서 찾은 3가지 + 일시 오류 재시도
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeOptions } from '../src/routes/options.js';
import { validateInput, MAX_PLAN_TASKS } from '../src/validator/validate.js';
import { parseTasks, MAX_PARSE_TEXT } from '../src/planner/parseTasks.js';
import { withTransientRetry, retryAfterMs } from '../src/services/llm.js';
import { task, settings, day } from './helpers.js';

describe('options: 돈이 드는 결정은 서버가 한다', () => {
  test('서버 mock 인데 브라우저가 live/replay 요청 → 거절', () => {
    assert.equal(sanitizeOptions({ mode: 'live' }, 'mock').ok, false);
    assert.equal(sanitizeOptions({ mode: 'replay' }, 'mock').ok, false);
  });
  test('낮추는 것은 허용 (서버 live → 브라우저 mock)', () => {
    const r = sanitizeOptions({ mode: 'mock' }, 'live');
    assert.equal(r.ok, true);
    assert.equal(r.options.mode, 'mock');
  });
  test('시도 횟수는 서버 기본값(우선순위 2·계획 3)을 넘지 못함', () => {
    const r = sanitizeOptions({ maxPlanAttempts: 40, maxPriorityAttempts: 40 }, 'mock');
    assert.equal(r.options.maxPlanAttempts, 3);
    assert.equal(r.options.maxPriorityAttempts, 2);
    assert.equal(sanitizeOptions({ maxPlanAttempts: -1 }).options.maxPlanAttempts, undefined);
  });
  test("mock 이름에 경로('../') 금지", () => {
    assert.equal(sanitizeOptions({ mock: '../../client' }).ok, false);
    assert.equal(sanitizeOptions({ mock: 'retry-pass' }).ok, true);
  });
});

describe('입력 상한', () => {
  test('정상 과제 1개는 통과 (아래 실패 테스트가 다른 이유로 실패하지 않음을 확인)', () => {
    assert.equal(validateInput([task('t1', day(7), 2)], settings()).ok, true);
  });
  test(`과제 ${MAX_PLAN_TASKS + 1}개 → INVALID_INPUT`, () => {
    const many = Array.from({ length: MAX_PLAN_TASKS + 1 }, (_, i) => task(`t${i}`, day(30), 0.5));
    const r = validateInput(many, settings());
    assert.equal(r.ok, false);
    assert.match(r.errors[0].message, /최대/);
  });
  test('과제명 101자 → INVALID_INPUT', () => {
    const r = validateInput([task('t1', day(7), 2, { title: 'a'.repeat(101) })], settings());
    assert.equal(r.ok, false);
    assert.equal(r.errors[0].field, 'tasks[0].title');
  });
  test(`자연어 입력 ${MAX_PARSE_TEXT + 1}자 → AI 호출 없이 INVALID_INPUT`, async () => {
    const r = await parseTasks({ text: 'a'.repeat(MAX_PARSE_TEXT + 1), today: '2026-12-08', mode: 'mock' });
    assert.equal(r.status, 'INVALID_INPUT');
  });
});

describe('일시 오류 재시도 (호출 실패용, 규칙 위반 재요청과 별개)', () => {
  const httpErr = (status, retryAfterMs) => Object.assign(new Error(`HTTP ${status}`), { status, retryAfterMs });
  const noSleep = { sleep: async () => {}, baseMs: 1 };

  test('503 → 503 → 성공: 3번째에 성공, 대기 기록 2건', async () => {
    let n = 0; const log = [];
    const r = await withTransientRetry(async () => { if (++n < 3) throw httpErr(503); return 'ok'; }, log, noSleep);
    assert.equal(r, 'ok');
    assert.equal(n, 3);
    assert.equal(log.length, 2);
  });
  test('401(키 오류)·404(모델명 오류)는 다시 보내도 같으므로 즉시 실패', async () => {
    for (const status of [400, 401, 403, 404]) {
      let n = 0;
      await assert.rejects(withTransientRetry(async () => { n++; throw httpErr(status); }, [], noSleep));
      assert.equal(n, 1, `HTTP ${status}`);
    }
  });
  test('429 인데 60초 기다리라 함(하루 한도 가능성) → 기다리지 않고 실패', async () => {
    let n = 0;
    await assert.rejects(withTransientRetry(async () => { n++; throw httpErr(429, 60_000); }, [], noSleep));
    assert.equal(n, 1);
  });
  test('재시도 횟수를 다 쓰면 마지막 오류를 그대로 던짐', async () => {
    let n = 0;
    await assert.rejects(withTransientRetry(async () => { n++; throw httpErr(500); }, [], { ...noSleep, retries: 2 }), /HTTP 500/);
    assert.equal(n, 3);
  });
  test('retryDelay 읽기: 헤더(초) · 본문 "12s"', () => {
    assert.equal(retryAfterMs('3'), 3000);
    assert.equal(retryAfterMs(null, '{"retryDelay": "12s"}'), 12000);
    assert.equal(retryAfterMs(null, 'nothing'), undefined);
  });
});

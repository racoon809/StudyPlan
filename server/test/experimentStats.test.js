import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionStats, retrySentence } from '../src/metrics/experimentStats.js';

// rows.jsonl 한 줄을 흉내 낸다
const row = (status, first, extra = {}) => ({ status, first, passedAt: null, discarded: [], ...extra });
const ok1 = { ok: true, readable: true };
const bad1 = { ok: false, readable: true };
const unread1 = { ok: false, readable: false };

test('초기 오답 N = 수정 M + 미수정 K + 재요청 중 호출 오류 E', () => {
  const s = versionStats([
    row('PASSED', ok1, { passedAt: 1 }),              // 1차 통과 → 오답 아님
    row('PASSED', bad1, { passedAt: 2 }),             // 오답 → 2차 수정
    row('PASSED', unread1, { passedAt: 3 }),          // 읽기 불가 → 3차 수정
    row('FAILED_MAX_RETRIES', bad1),                  // 오답 → 미수정
    row('LLM_ERROR', bad1, { callError: { afterPlanAttempts: 1 } }),   // 오답 → 재요청 중 호출 오류
  ]);
  assert.deepEqual(s.retry, { initialWrong: 4, unreadableFirst: 1, fixed: 2, fixedAt2: 1, fixedAt3: 1, notFixed: 1, interrupted: 1 });
  assert.equal(s.retry.fixed + s.retry.notFixed + s.retry.interrupted, s.retry.initialWrong);
});

test('호출 오류는 계획 실패와 따로 센다: 1차 전 오류는 1차 분모에서, 재요청 중 오류는 최종 분모에서만 빠진다', () => {
  const s = versionStats([
    row('PASSED', ok1, { passedAt: 1 }),
    row('LLM_ERROR', undefined),                                     // 1차 응답도 못 받음
    row('LLM_ERROR', bad1),                                          // 1차는 받고 재요청 중 끊김
    row('FAILED_MAX_RETRIES', bad1),
    row('PASSED', bad1, { passedAt: 2, discarded: [{ stage: 'plan' }] }),   // 429 로 한 번 버리고 다시 한 회차
  ]);
  assert.equal(s.runs, 5);
  assert.deepEqual([s.firstPass, s.firstN], [1, 4]);
  assert.deepEqual([s.finalPass, s.finalN], [2, 3]);
  assert.deepEqual(s.callError, { total: 2, beforeFirst: 1, duringRetry: 1, discarded429: 1 });
});

test('문장: v3·v4 를 같은 형식으로, 예상과 달라도 있는 그대로', () => {
  const v3 = versionStats([row('FAILED_MAX_RETRIES', bad1), row('PASSED', bad1, { passedAt: 3 }), row('PASSED', ok1, { passedAt: 1 })]);
  assert.equal(retrySentence('v3', v3), 'v3: 초기 오답 2건 중 재요청으로 1건 수정 (한도(3회)까지 미수정 1건) — 재요청 방식: 같은 프롬프트로 다시 뽑기');
  const v4 = versionStats([row('PASSED', ok1, { passedAt: 1 })]);
  assert.match(retrySentence('v4', v4), /초기 오답 0건/);
  assert.match(retrySentence('v4', versionStats([row('LLM_ERROR', undefined)])), /1차 응답을 받은 실행 없음 \(호출 오류 1건\)/);
});

// 프롬프트 버전: 각 버전이 "딱 한 가지씩" 추가하는지 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPrompts } from '../src/prompts/index.js';
import { loadDemo } from './helpers.js';

const { tasks, settings } = loadDemo('demo-tasks.json');
const priority = { rankings: [{ taskId: 't4', rank: 1, reason: 'x' }] };
const ctx = { tasks, settings, priority };
const plan = (v) => getPrompts(v).plan.build(ctx);

test('v1: JSON 모드 없음, 스키마·규칙·날짜표 없음, 하루 시간만', () => {
  const p = plan('v1');
  assert.equal(p.jsonMode, false);
  assert.doesNotMatch(p.user, /"days"/);
  assert.doesNotMatch(p.user, /반드시 지킬 규칙/);
  assert.match(p.user, /하루에 4시간/);
  assert.doesNotMatch(p.user, /2026-11-29/, 'v1 은 0시간 예외 날짜를 알려 주지 않음');
});

test('v2: + 스키마·JSON 모드·예외 날짜', () => {
  const p = plan('v2');
  assert.equal(p.jsonMode, true);
  assert.match(p.user, /\{"days": \[\{"date"/);
  assert.match(p.user, /"2026-11-29":0/);
  assert.doesNotMatch(p.user, /반드시 지킬 규칙/);
});

test('v3: + 규칙 명시, 코드가 계산한 날짜·요일·가용 시간·마감 전날', () => {
  const p = plan('v3');
  assert.match(p.user, /반드시 지킬 규칙/);
  assert.match(p.user, /2026-11-29\(일\) 가용 0시간/);
  assert.match(p.user, /2026-12-03\(목\) 가용 1시간/);
  assert.match(p.user, /t2 운영체제 기말고사 \| 마감 2026-12-04\(금\) \| 공부 가능 마지막 날 2026-12-03\(목\)/);
  assert.match(p.user, /2026-12-07\(월\) 가용 4시간\s*\n\n과제/, '날짜표는 가장 늦은 공부 가능일(12/7)까지');
});

test('v4: 첫 시도는 v3 와 동일, 재시도만 위반 피드백 추가', () => {
  const v4 = getPrompts('v4').plan;
  assert.deepEqual(v4.build(ctx), plan('v3'));
  const prev = { text: '{"days":[]}', violations: [{ rule: 'R3_DAILY_OVER', message: '11/29(일) 배정 2시간 > 가용 0시간' }] };
  const r = v4.retry(ctx, prev);
  assert.match(r.user, /1\. \[R3_DAILY_OVER\] 11\/29\(일\) 배정 2시간 > 가용 0시간/);
  assert.match(r.user, /직전 답변:\n\{"days":\[\]\}/);
  assert.equal(getPrompts('v3').plan.feedback, false, 'v3 재시도는 같은 프롬프트로 다시 뽑기');
});

test('없는 버전은 에러', () => {
  assert.throws(() => getPrompts('v5'), /알 수 없는 프롬프트 버전/);
});

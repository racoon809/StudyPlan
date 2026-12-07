// 재요청 루프: mock 시나리오로 5가지 상태를 모두 재현
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runPlanner, pickBest } from '../src/planner/loop.js';
import { loadDemo, task, settings, day } from './helpers.js';

const LOG = path.join(os.tmpdir(), `studyplan-test-${process.pid}.jsonl`);
before(() => { process.env.LLM_LOG_FILE = LOG; fs.rmSync(LOG, { force: true }); });

const demo = loadDemo('demo-tasks.json');
const run = (options, data = demo) => runPlanner({ tasks: data.tasks, settings: data.settings, options: { mode: 'mock', ...options } });
const planAttempts = (r) => r.attempts.filter((a) => a.stage === 'plan');

describe('5가지 상태', () => {
  test('PASSED: 한 번에 통과 (호출 2회 = 우선순위 1 + 계획 1)', async () => {
    const r = await run({});
    assert.equal(r.status, 'PASSED');
    assert.equal(r.calls, 2);
    assert.equal(r.bestAttempt, 1);
    assert.equal(r.priority.rankings.length, 5);
    assert.equal(r.plan.days.length, 11);
  });

  test('PASSED: 1차 위반 3건 → 2차 통과 (코드블록은 경고만)', async () => {
    const r = await run({ mock: 'retry-pass' });
    assert.equal(r.status, 'PASSED');
    const [a1, a2] = planAttempts(r);
    assert.equal(a1.ok, false);
    assert.equal(a1.violations.length, 3);
    assert.deepEqual(a1.counts, { R2_AFTER_DEADLINE: 1, R3_DAILY_OVER: 2 });
    assert.deepEqual(a1.warnings, ['FENCED_JSON', 'EXTRA_TEXT'], '결정 7-b: 코드블록·설명 문장은 벗겨 읽고 경고로 기록');
    assert.equal(a2.ok, true);
    assert.equal(r.calls, 3);
  });

  test('INFEASIBLE: AI 호출 0회', async () => {
    const r = await run({}, loadDemo('demo-infeasible.json'));
    assert.equal(r.status, 'INFEASIBLE');
    assert.equal(r.calls, 0);
    assert.equal(r.attempts.length, 0);
    assert.equal(r.shortages[0].shortage, 2);
    assert.match(r.message, /2시간 부족/);
  });

  test('FAILED_MAX_RETRIES(plan): 3·1·2건 → 최소 위반인 2차를 반환, 위반도 함께', async () => {
    const r = await run({ mock: 'always-fail' });
    assert.equal(r.status, 'FAILED_MAX_RETRIES');
    assert.equal(r.stage, 'plan');
    assert.deepEqual(planAttempts(r).map((a) => a.violations.length), [3, 1, 2]);
    assert.equal(r.bestAttempt, 2);
    assert.equal(r.remainingViolations.length, 1);
    assert.ok(r.plan, '읽을 수 있는 계획이면 경고와 함께 보여 준다');
    assert.match(r.message, /그대로 따르지 마세요/);
    assert.equal(r.calls, 4, '우선순위 1 + 계획 3 = 한도 내');
  });

  test('FAILED_MAX_RETRIES(plan): 전부 읽을 수 없으면 계획 없이 실패', async () => {
    const r = await run({ mock: 'broken-json' });
    assert.equal(r.status, 'FAILED_MAX_RETRIES');
    assert.equal(r.plan, null);
    assert.ok(planAttempts(r).every((a) => !a.parsed));
  });

  test('FAILED_MAX_RETRIES(priority): 우선순위 2회 실패 시 계획 단계로 가지 않음', async () => {
    const r = await run({ mock: 'priority-fail' });
    assert.equal(r.status, 'FAILED_MAX_RETRIES');
    assert.equal(r.stage, 'priority');
    assert.equal(r.calls, 2);
    assert.equal(planAttempts(r).length, 0);
    const msgs = r.remainingViolations.map((v) => v.message).join('\n');
    assert.match(msgs, /'t9'는 과제 목록에 없는 taskId/);
    assert.match(msgs, /t5\)이 우선순위에서 빠짐/);
  });

  test('LLM_ERROR: 호출 실패는 즉시 중단, 시도에 넣지 않음', async () => {
    const r = await run({ mock: 'llm-error' });
    assert.equal(r.status, 'LLM_ERROR');
    assert.equal(r.stage, 'priority');
    assert.match(r.message, /429/);
    assert.ok(r.runId);
    assert.equal(r.attempts.length, 0);
  });

  test('INVALID_INPUT: 중복 taskId, 알 수 없는 프롬프트 버전', async () => {
    const dup = await run({}, { tasks: [task('a', day(3), 1), task('a', day(4), 1)], settings: settings() });
    assert.equal(dup.status, 'INVALID_INPUT');
    assert.equal(dup.calls, 0);
    const ver = await run({ promptVersion: 'v9' });
    assert.equal(ver.status, 'INVALID_INPUT');
  });
});

describe('옵션', () => {
  test('validate:false → 1회만 생성하고 판정은 기록 (재요청 없음)', async () => {
    const r = await run({ mock: 'retry-pass', validate: false });
    assert.equal(r.status, 'FAILED_MAX_RETRIES');
    assert.equal(r.validation, 'off');
    assert.equal(planAttempts(r).length, 1);
    assert.equal(planAttempts(r)[0].violations.length, 3);
  });

  test('allowFence:false (결정 7-a) → 코드블록 응답은 읽을 수 없는 것으로 처리', async () => {
    const r = await run({ mock: 'retry-pass', allowFence: false });
    const [a1] = planAttempts(r);
    assert.equal(a1.parsed, false);
    assert.match(a1.violations[0].message, /코드블록/);
  });
});

test('pickBest: 읽을 수 있는 것 > 위반 적은 것 > 나중 시도', () => {
  const a = (attempt, parsed, n) => ({ attempt, parsed, violations: Array(n).fill({}) });
  assert.equal(pickBest([a(1, false, 1), a(2, true, 5)]).attempt, 2);
  assert.equal(pickBest([a(1, true, 2), a(2, true, 1), a(3, true, 3)]).attempt, 2);
  assert.equal(pickBest([a(1, true, 1), a(2, true, 1)]).attempt, 2);
});

test('runs.jsonl 기록: 한 요청의 모든 호출이 같은 requestId·단계·시도 번호로 남음', async () => {
  fs.rmSync(LOG, { force: true });
  const r = await run({ mock: 'retry-pass' });
  const lines = fs.readFileSync(LOG, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(lines.map((l) => [l.requestId, l.stage, l.attempt, l.mockFile]), [
    [r.requestId, 'priority', 1, 'priority'],
    [r.requestId, 'plan', 1, 'retry-pass/plan.1'],
    [r.requestId, 'plan', 2, 'retry-pass/plan.2'],
  ]);
});

describe('EDF 대안 계획 (멘토 피드백)', () => {
  test('FAILED_MAX_RETRIES(plan): AI 최소 위반 계획과 별도로 EDF 대안이 오고, 대안은 위반 0건', async () => {
    const r = await run({ mock: 'always-fail' });
    assert.equal(r.status, 'FAILED_MAX_RETRIES');
    assert.ok(r.plan, 'AI 최소 위반 계획은 그대로 유지');
    assert.equal(r.alternative.kind, 'EDF');
    assert.equal(r.alternative.violations, 0);
    assert.match(r.alternative.note, /AI가 만든 계획이 아닙니다/);
    assert.notDeepEqual(r.alternative.plan, r.plan);
  });
  test('읽을 수 없는 응답·우선순위 실패에도 대안 제공', async () => {
    assert.equal((await run({ mock: 'broken-json' })).alternative.violations, 0);
    assert.equal((await run({ mock: 'priority-fail' })).alternative.kind, 'EDF');
  });
  test('PASSED·INFEASIBLE·LLM_ERROR 에는 대안 없음', async () => {
    assert.equal((await run({ mock: 'retry-pass' })).alternative, undefined);
    assert.equal((await run({}, loadDemo('demo-infeasible.json'))).alternative, undefined);
    assert.equal((await run({ mock: 'llm-error' })).alternative, undefined);
  });
});

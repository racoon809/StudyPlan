import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planQuality } from '../src/metrics/planQuality.js';
import { reasonCheck } from '../src/metrics/reasonCheck.js';
import { scheduleEDF } from '../src/scheduler/edf.js';
import { runPlanner } from '../src/planner/loop.js';
import { loadDemo, task, settings, day } from './helpers.js';

const { tasks, settings: S } = loadDemo('demo-tasks.json');
const fixed = JSON.parse(fs.readFileSync(new URL('../../data/fixed-priority.json', import.meta.url)));

test('EDF 계획 지표: 손으로 확인한 값과 일치', () => {
  const q = planQuality(scheduleEDF(tasks, S).plan, tasks, S, fixed);
  assert.equal(q.violations, 0);
  // 시험: t2(OS, 12/4) 직전 2일(12/2,12/3) 0h, t4(DB, 11/26) 직전 2일(11/24,11/25)에 2h/2h
  assert.equal(q.examPrep, (0 + 1) / 2);
  // 몰아하기: t1 4/6, t2 4/10, t3 4/8, t4 2/2, t5 4/12
  assert.ok(Math.abs(q.cramming - (4 / 6 + 4 / 10 + 4 / 8 + 1 + 4 / 12) / 5) < 1e-9);
});

test('같은 계획 → 같은 지표 (결정적)', () => {
  const p = scheduleEDF(tasks, S).plan;
  assert.deepEqual(planQuality(p, tasks, S, fixed), planQuality(p, tasks, S, fixed));
});

test('몰아하기 지수: 하루에 다 하면 1, 둘로 나누면 0.5', () => {
  const ts = [task('a', day(5), 4)];
  const s = settings();
  assert.equal(planQuality({ days: [{ date: day(0), sessions: [{ taskId: 'a', hours: 4 }] }] }, ts, s).cramming, 1);
  assert.equal(planQuality({ days: [
    { date: day(0), sessions: [{ taskId: 'a', hours: 2 }] }, { date: day(1), sessions: [{ taskId: 'a', hours: 2 }] },
  ] }, ts, s).cramming, 0.5);
});

test('근거 대조: 2D 화면에서 본 "중요도 5지만"(실제 3)을 잡음', () => {
  const ts = tasks.map((t) => (t.id === 't5' ? { ...t, importance: 3 } : t));
  const flags = reasonCheck(fixed, ts);
  assert.ok(flags.some((f) => f.taskId === 't5' && f.kind === 'importance'), JSON.stringify(flags));
});

test('근거 대조: 사실과 맞는 근거는 표시 없음, 없는 날짜·시간은 표시', () => {
  const ok = { rankings: [{ taskId: 't4', rank: 1, reason: '마감이 11/26으로 가깝고 2시간이면 끝난다.' }] };
  assert.deepEqual(reasonCheck(ok, tasks), []);
  const bad = { rankings: [{ taskId: 't4', rank: 1, reason: '11월 27일 마감이고 3시간 필요.' }] };
  assert.deepEqual(reasonCheck(bad, tasks).map((f) => f.kind), ['date', 'hours']);
});

test('fixedPriority: 우선순위 호출을 건너뛰고 계획만 생성', async () => {
  process.env.LLM_LOG_FILE = '/tmp/studyplan-metrics-test.jsonl';
  const r = await runPlanner({ tasks, settings: S, options: { mode: 'mock', fixedPriority: fixed } });
  assert.equal(r.status, 'PASSED');
  assert.equal(r.calls, 1);
  assert.deepEqual(r.priority, fixed);
  const bad = await runPlanner({ tasks, settings: S, options: { mode: 'mock', fixedPriority: { rankings: [] } } });
  assert.equal(bad.status, 'INVALID_INPUT');
});

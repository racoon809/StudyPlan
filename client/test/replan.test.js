import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReplan, defaults, floorHalf, ceilHalf } from '../src/lib/replan.js';

const settings = { today: '2026-11-24', dailyHours: 4, overrides: { '2026-11-29': 0 } };
const tasks = [
  { id: 't1', title: '알고리즘 과제 3', type: 'assignment', deadline: '2026-11-28', estimatedHours: 6, importance: 4 },
  { id: 't4', title: '데이터베이스 퀴즈 준비', type: 'exam', deadline: '2026-11-26', estimatedHours: 2, importance: 2 },
];

test('0.5 단위 반올림 방향: 한 시간은 내림, 오늘 쓴 시간은 올림', () => {
  assert.equal(floorHalf(1.49), 1); assert.equal(floorHalf(1.5), 1.5);
  assert.equal(ceilHalf(0.1), 0.5); assert.equal(ceilHalf(1), 1);
});

test('남은 시간 = 예상 − 한 시간, 다 한 과제는 빠진다, 원본은 그대로', () => {
  const r = buildReplan(tasks, settings, new Map([['t1', 1.5], ['t4', 2]]), 2.5);
  assert.deepEqual(r.tasks.map((t) => [t.id, t.estimatedHours]), [['t1', 4.5]]);
  assert.deepEqual(r.finished, ['데이터베이스 퀴즈 준비']);
  assert.equal(r.totalLeft, 4.5);
  assert.equal(tasks[0].estimatedHours, 6);                        // 원본 수정 없음
});

test('오늘 가용 시간은 예외로 덮어쓰고, 다른 예외는 유지', () => {
  const r = buildReplan(tasks, settings, new Map(), 1);
  assert.deepEqual(r.settings.overrides, { '2026-11-29': 0, '2026-11-24': 1 });
  assert.equal(settings.overrides['2026-11-24'], undefined);
});

test('엉뚱한 값은 범위 안으로: 음수·예상 초과·0.5 단위 아님', () => {
  const r = buildReplan(tasks, settings, new Map([['t1', -3], ['t4', 99]]), 30);
  assert.deepEqual(r.tasks.map((t) => t.estimatedHours), [6]);
  assert.equal(r.settings.overrides['2026-11-24'], 24);
});

test('두 번 재계획해도 두 번 빼지 않는다 (항상 원본 기준)', () => {
  const done = new Map([['t1', 2]]);
  const a = buildReplan(tasks, settings, done, 2);
  const b = buildReplan(tasks, settings, done, 2);
  assert.deepEqual(a, b);
});

test('기본값: 제목으로 타이머 누적을 찾고, 오늘 남은 시간 = 가용 − 오늘 기록(올림)', () => {
  const d = defaults(tasks, new Map([['알고리즘 과제 3', 1.7], ['없는 과제', 5]]), 4, 1.2);
  assert.deepEqual([...d.done], [['t1', 1.5], ['t4', 0]]);
  assert.equal(d.todayLeft, 2.5);
  assert.equal(defaults(tasks, new Map(), 1, 3).todayLeft, 0);
});

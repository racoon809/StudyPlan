import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMoves } from '../src/lib/plan.js';

const D = (date, ...s) => ({ date, sessions: s.map(([taskId, hours]) => ({ taskId, hours })) });
// server/mocks/retry-pass 와 같은 모양: 1차는 HCI 보고서(t3) 2h 를 가용 0h 인 11/29 에, 운영체제(t2) 1h 를 마감 당일 12/4 에 배정
const first = { days: [D('2026-11-28', ['t2', 2]), D('2026-11-29', ['t3', 2]), D('2026-12-03'), D('2026-12-04', ['t5', 4], ['t2', 1])] };
const second = { days: [D('2026-11-28', ['t3', 2], ['t2', 2]), D('2026-12-03', ['t2', 1]), D('2026-12-04', ['t5', 4])] };
const viol = [
  { rule: 'R2_AFTER_DEADLINE', date: '2026-12-04', taskId: 't2', message: '마감 당일' },
  { rule: 'R3_DAILY_OVER', date: '2026-11-29', message: '11/29(일) 배정 2시간 > 가용 0시간 (2시간 초과)' },
  { rule: 'R3_DAILY_OVER', date: '2026-12-04', message: '12/4 5시간 > 4시간' },
];

test('재요청 전후: 어느 과제가 어느 날짜에서 어느 날짜로 옮겨졌는지 + 이유(앞 시도의 위반)', () => {
  const m = planMoves(first, second, viol);
  assert.deepEqual(m.map(({ taskId, hours, from, to }) => ({ taskId, hours, from, to })), [
    { taskId: 't3', hours: 2, from: '2026-11-29', to: '2026-11-28' },   // README 예시: HCI 보고서 2h 11/29(가용 0h) → 11/28
    { taskId: 't2', hours: 1, from: '2026-12-04', to: '2026-12-03' },
  ]);
  assert.deepEqual(m[0].reasons.map((v) => v.rule), ['R3_DAILY_OVER']);
  assert.deepEqual(m[1].reasons.map((v) => v.rule).sort(), ['R2_AFTER_DEADLINE', 'R3_DAILY_OVER']);
});

test('옮긴 게 아니라 줄이거나 늘린 것은 from/to 한쪽이 null, 같은 계획이면 빈 목록', () => {
  assert.deepEqual(planMoves(second, second), []);
  const m = planMoves({ days: [D('2026-11-25', ['t1', 3])] }, { days: [D('2026-11-25', ['t1', 2]), D('2026-11-26', ['t4', 1])] });
  assert.deepEqual(m.map(({ taskId, hours, from, to }) => [taskId, hours, from, to]), [['t1', 1, '2026-11-25', null], ['t4', 1, null, '2026-11-26']]);
  assert.deepEqual(planMoves(null, null), []);      // 읽을 수 없던 시도(value 없음)도 안전
});

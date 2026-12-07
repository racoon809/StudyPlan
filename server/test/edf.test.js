// "사전 검사 통과 ⇔ 규칙을 지키는 계획이 존재" 를 AI 설명이 아니라 테스트로 검증
//
// 전제 조건 (validateInput 이 강제함)
//   P1. 예상 시간: 0보다 큰 0.5 단위
//   P2. 날짜별 가용 시간: 0 이상 0.5 단위 (0h 날 허용)
//   P3. 마감일 ≥ 오늘 (마감이 오늘이면 공부 가능일 0일)
//   P4. 과제는 0.5시간 단위로 여러 날에 자유롭게 나눌 수 있다 (최소 세션 길이·연속성 제약 없음)
//   P5. 제약은 R2(마감 전날까지)와 R3(하루 가용 시간)뿐이다 (과제별 하루 상한 등 없음)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { checkFeasibility, validatePlan, validateInput } from '../src/validator/validate.js';
import { scheduleEDF } from '../src/scheduler/edf.js';
import { availableHours } from '../src/utils/date.js';
import { toUnits } from '../src/validator/rules.js';
import { loadDemo, task, settings, day, rng, existsPlan } from './helpers.js';

describe('시연 데이터', () => {
  test('demo-tasks.json: EDF 성공, 첫날은 마감 빠른 t4 → t1 순', () => {
    const { tasks, settings: s } = loadDemo('demo-tasks.json');
    const r = scheduleEDF(tasks, s);
    assert.equal(r.ok, true);
    assert.deepEqual(r.plan.days[0], { date: '2026-11-24', sessions: [{ taskId: 't4', hours: 2 }, { taskId: 't1', hours: 2 }] });
    assert.equal(r.plan.days.some((d) => d.date === '2026-11-29'), false, '0h 인 11/29 에는 배정 없음');
  });
  test('demo-infeasible.json: EDF 실패, t1 2시간 남음', () => {
    const { tasks, settings: s } = loadDemo('demo-infeasible.json');
    assert.deepEqual(scheduleEDF(tasks, s).unscheduled, [{ taskId: 't1', hours: 2 }]);
  });
});

// 작은 무작위 입력 생성: 오늘부터 D일(1~4), 과제 1~3개
function smallCase(R) {
  const D = R.int(1, 4);
  const overrides = {};
  for (let k = 0; k < D; k++) overrides[day(k)] = R.int(0, 3) / 2; // 0~1.5h, 0h 자주 등장
  const s = settings({ dailyHours: 1, overrides });
  const n = R.int(1, 3);
  const tasks = Array.from({ length: n }, (_, i) => task(`t${i}`, day(R.int(0, D)), R.int(1, 4) / 2));
  // 같은 마감이 자주 나오도록 일부러 범위를 좁게 잡음
  const caps = Array.from({ length: D }, (_, k) => toUnits(availableHours(day(k), s)));
  const items = tasks.map((t) => ({ need: toUnits(t.estimatedHours), lastIdx: dayIndex(t.deadline) - 1 }));
  return { tasks, s, caps, items };
}
const dayIndex = (d) => Math.round((Date.parse(d) - Date.parse(day(0))) / 864e5);

describe('주장 검증: 사전 검사 ⇔ 해 존재 ⇔ EDF 성공', () => {
  test('작은 입력 3,000건: 완전 탐색(정답)과 사전 검사 결과가 모두 일치', () => {
    const R = rng(20261124);
    let feasible = 0;
    for (let i = 0; i < 3000; i++) {
      const { tasks, s, caps, items } = smallCase(R);
      assert.equal(validateInput(tasks, s).ok, true);
      const truth = existsPlan(caps, items);          // EDF 와 무관한 독립 판정
      const pre = checkFeasibility(tasks, s).ok;
      const edf = scheduleEDF(tasks, s);
      assert.equal(pre, truth, `사전 검사 ≠ 완전 탐색: ${JSON.stringify({ tasks, s })}`);
      assert.equal(edf.ok, truth, `EDF ≠ 완전 탐색: ${JSON.stringify({ tasks, s })}`);
      if (truth) {
        feasible++;
        const v = validatePlan(edf.plan, { tasks, settings: s });
        assert.equal(v.ok, true, JSON.stringify(v.violations));
      }
    }
    // 가능/불가능이 한쪽으로 쏠리지 않았는지 (테스트 자체의 의미 확인)
    assert.ok(feasible > 300 && feasible < 2700, `feasible=${feasible}`);
  });

  test('큰 입력 1,000건 (과제 최대 8개, 21일): 사전 검사 통과 ⇔ EDF 계획이 R1~R5 전부 통과', () => {
    const R = rng(7);
    for (let i = 0; i < 1000; i++) {
      const overrides = {};
      for (let k = 0; k < 21; k++) if (R.next() < 0.3) overrides[day(k)] = R.int(0, 16) / 2;
      const s = settings({ dailyHours: R.int(0, 12) / 2, overrides });
      const tasks = Array.from({ length: R.int(1, 8) }, (_, j) => task(`t${j}`, day(R.int(0, 21)), R.int(1, 24) / 2));
      const pre = checkFeasibility(tasks, s).ok;
      const edf = scheduleEDF(tasks, s);
      assert.equal(edf.ok, pre);
      if (pre) assert.equal(validatePlan(edf.plan, { tasks, settings: s }).ok, true);
    }
  });
});

describe('전제 조건이 깨지면 주장도 깨진다 (한계 확인)', () => {
  test('P4 위반: "세션은 최소 1시간" 제약이 생기면 사전 검사를 통과해도 해가 없을 수 있음', () => {
    // 마감 day(2), 오늘 0.5h + 내일 0.5h = 1h, 과제 1h
    const s = settings({ overrides: { [day(0)]: 0.5, [day(1)]: 0.5 } });
    const tasks = [task('a', day(2), 1)];
    assert.equal(checkFeasibility(tasks, s).ok, true, '사전 검사는 통과');
    assert.equal(existsPlan([1, 1], [{ need: 2, lastIdx: 1 }], 1), true, '0.5h 세션 허용 시 해 있음');
    assert.equal(existsPlan([1, 1], [{ need: 2, lastIdx: 1 }], 2), false, '최소 1h 세션이면 해 없음');
  });

  test('P1 위반(0.5 단위 아닌 시간)은 입력 단계에서 차단되어 사전 검사까지 오지 않음', () => {
    assert.equal(validateInput([task('a', day(2), 1.3)], settings()).ok, false);
  });
});

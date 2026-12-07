// 사전 검사(INFEASIBLE) — 마감일별 누적 비교
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { checkFeasibility } from '../src/validator/validate.js';
import { loadDemo, task, settings, day } from './helpers.js';

const pick = (r) => r.checkpoints.map(({ deadline, required, capacity, ok }) => ({ deadline, required, capacity, ok }));

describe('시연 데이터', () => {
  test('demo-tasks.json: 통과, 마감별 누적값이 손 계산과 일치', () => {
    const { tasks, settings: s } = loadDemo('demo-tasks.json');
    const r = checkFeasibility(tasks, s);
    assert.equal(r.ok, true);
    assert.deepEqual(pick(r), [
      { deadline: '2026-11-26', required: 2, capacity: 8, ok: true },
      { deadline: '2026-11-28', required: 8, capacity: 16, ok: true },
      { deadline: '2026-12-02', required: 16, capacity: 28, ok: true },
      { deadline: '2026-12-04', required: 26, capacity: 33, ok: true },
      { deadline: '2026-12-08', required: 38, capacity: 49, ok: true },
    ]);
  });

  test('demo-infeasible.json: 11/25 지점에서 2시간 부족', () => {
    const { tasks, settings: s } = loadDemo('demo-infeasible.json');
    const r = checkFeasibility(tasks, s);
    assert.equal(r.ok, false);
    assert.deepEqual(r.shortages, [
      { deadline: '2026-11-25', required: 6, capacity: 4, shortage: 2, taskIds: ['t1'] },
    ]);
    assert.match(r.message, /11\/25\(수\)까지 마감인 ‘알고리즘 과제 3’에 총 6시간/);
    assert.match(r.message, /11\/24\(화\)까지 공부할 수 있는 시간은 4시간/);
    assert.match(r.message, /2시간 부족/);
  });
});

describe('경계 조건 (멘토 피드백)', () => {
  test('총합은 충분해도 앞쪽 마감이 모자라면 INFEASIBLE (총합 비교로는 못 잡는 경우)', () => {
    const tasks = [task('a', day(1), 6), task('b', day(20), 1)];
    const r = checkFeasibility(tasks, settings());
    assert.equal(r.ok, false);
    assert.equal(r.shortages[0].deadline, day(1));
    assert.equal(r.shortages[0].shortage, 2);
    // 반면 마지막 지점은 넉넉함 → 총합만 봤다면 통과시켰을 것
    assert.equal(r.checkpoints.at(-1).ok, true);
  });

  test('같은 마감 과제 여러 개: 하나씩은 되지만 합치면 부족', () => {
    // 마감 day(2) → 공부 가능일 2일 × 4h = 8h
    const each5 = [task('a', day(2), 5), task('b', day(2), 5)];
    const r = checkFeasibility(each5, settings());
    assert.equal(r.ok, false);
    assert.equal(r.checkpoints.length, 1, '같은 마감일은 하나의 검사 지점');
    assert.deepEqual(r.shortages[0], { deadline: day(2), required: 10, capacity: 8, shortage: 2, taskIds: ['a', 'b'] });

    const each4 = [task('a', day(2), 4), task('b', day(2), 4)];
    assert.equal(checkFeasibility(each4, settings()).ok, true, '정확히 같으면 통과');
  });

  test('가용 0시간인 날이 끼어 있음', () => {
    const s = settings({ overrides: { [day(0)]: 0 } }); // 오늘 0h
    // 마감 day(2): 오늘 0 + 내일 4 = 4h
    assert.equal(checkFeasibility([task('a', day(2), 4)], s).ok, true);
    const r = checkFeasibility([task('a', day(2), 4.5)], s);
    assert.equal(r.ok, false);
    assert.equal(r.shortages[0].capacity, 4);
    assert.equal(r.shortages[0].shortage, 0.5);
  });

  test('마감이 내일(today+1): 오늘 하루만 사용 가능', () => {
    assert.equal(checkFeasibility([task('a', day(1), 4)], settings()).ok, true);
    assert.equal(checkFeasibility([task('a', day(1), 4.5)], settings()).ok, false);
    // 오늘이 0h 이면 아무리 작아도 불가
    const r = checkFeasibility([task('a', day(1), 0.5)], settings({ overrides: { [day(0)]: 0 } }));
    assert.equal(r.ok, false);
    assert.equal(r.shortages[0].capacity, 0);
  });

  test('마감이 오늘: 공부할 날이 없음 → 전용 안내 문구', () => {
    const r = checkFeasibility([task('a', day(0), 1)], settings());
    assert.equal(r.ok, false);
    assert.equal(r.shortages[0].capacity, 0);
    assert.match(r.message, /마감 전에 공부할 수 있는 날이 없습니다/);
  });

  test('부족 지점이 여러 개면 모두 반환, 안내는 가장 이른 지점 기준', () => {
    const tasks = [task('a', day(1), 5), task('b', day(2), 4)];
    const r = checkFeasibility(tasks, settings());
    assert.deepEqual(r.shortages.map((s) => [s.deadline, s.shortage]), [[day(1), 1], [day(2), 1]]);
    assert.match(r.message, /‘과제 a’에 총 5시간/);
  });

  test('0.5시간 단위 누적에 부동소수 오차가 없음', () => {
    const tasks = Array.from({ length: 10 }, (_, i) => task(`t${i}`, day(3), 1.5)); // 15h
    const s = settings({ dailyHours: 5 }); // 3일 × 5 = 15h
    assert.equal(checkFeasibility(tasks, s).ok, true);
  });
});

// 계획 검증 R1~R5 — 정상·위반·이상 데이터
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan, RULE } from '../src/validator/validate.js';
import { scheduleEDF } from '../src/scheduler/edf.js';
import { loadDemo, task, settings, day } from './helpers.js';

// 기본 상황: 과제 a(마감 day(3), 4h), b(마감 day(3), 2h), 하루 4h, 내일 0h
const TASKS = [task('a', day(3), 4), task('b', day(3), 2)];
const S = settings({ overrides: { [day(1)]: 0 } });
const CTX = { tasks: TASKS, settings: S };
const OK_PLAN = {
  days: [
    { date: day(0), sessions: [{ taskId: 'a', hours: 4 }] },
    { date: day(2), sessions: [{ taskId: 'b', hours: 2 }] },
  ],
};
const rules = (r) => r.violations.map((v) => v.rule);
const clone = (o) => structuredClone(o);

describe('정상', () => {
  test('손으로 만든 정상 계획', () => {
    assert.deepEqual(validatePlan(OK_PLAN, CTX), { ok: true, violations: [], counts: {}, warnings: [] });
  });
  test('문자열(LLM 원문)로 들어와도 동일', () => {
    assert.equal(validatePlan(JSON.stringify(OK_PLAN), CTX).ok, true);
  });
  test('demo-tasks.json 의 EDF 계획은 통과', () => {
    const { tasks, settings: s } = loadDemo('demo-tasks.json');
    assert.equal(validatePlan(scheduleEDF(tasks, s).plan, { tasks, settings: s }).ok, true);
  });
  test('세션이 빈 과거 날짜는 위반 아님', () => {
    const p = clone(OK_PLAN);
    p.days.push({ date: day(-1), sessions: [] });
    assert.equal(validatePlan(p, CTX).ok, true);
  });
});

describe('R1 SCHEMA', () => {
  const r1 = (plan, opts) => {
    const r = validatePlan(plan, CTX, opts);
    assert.equal(r.ok, false);
    assert.ok(r.violations.some((v) => v.rule === RULE.SCHEMA), JSON.stringify(r.violations));
    return r;
  };
  test('깨진 JSON 문자열', () => {
    assert.match(r1('{"days": [').violations[0].message, /JSON 파싱 실패/);
    r1('계획은 다음과 같습니다: {"days": []}');
    r1('');
  });
  test('```json 코드블록: 기본은 R1, allowFence 면 통과 + 경고', () => {
    const fenced = '```json\n' + JSON.stringify(OK_PLAN) + '\n```';
    assert.match(r1(fenced).violations[0].message, /코드블록/);
    const r = validatePlan(fenced, CTX, { allowFence: true });
    assert.equal(r.ok, true);
    assert.deepEqual(r.warnings, ['FENCED_JSON']);
  });
  test('설명 문장 + 코드블록: allowFence 면 블록만 읽고 EXTRA_TEXT 경고', () => {
    const mixed = '계획입니다.\n```json\n' + JSON.stringify(OK_PLAN) + '\n```\n도움이 되길 바랍니다.';
    r1(mixed);
    const r = validatePlan(mixed, CTX, { allowFence: true });
    assert.equal(r.ok, true);
    assert.deepEqual(r.warnings, ['FENCED_JSON', 'EXTRA_TEXT']);
  });
  test('최상위 구조 오류는 즉시 반환 (다른 규칙 검사 안 함)', () => {
    for (const bad of [null, [], {}, { days: {} }, { plan: [] }, 42]) {
      assert.equal(r1(bad).violations.length, 1, JSON.stringify(bad));
    }
  });
  test('존재하지 않는 날짜·형식 다른 날짜', () => {
    for (const d of ['2026-02-30', '2026-11-5', '11/25', null]) {
      const p = clone(OK_PLAN);
      p.days[1].date = d;
      r1(p);
    }
  });
  test('날짜 중복 항목', () => {
    const p = clone(OK_PLAN);
    p.days.push({ date: day(0), sessions: [] });
    r1(p);
  });
  test('sessions 가 배열 아님 / 세션이 객체 아님', () => {
    r1({ days: [{ date: day(0), sessions: 'a:4' }] });
    r1({ days: [{ date: day(0), sessions: ['a'] }] });
  });
  test('시간 이상치: 음수·0·문자열·0.5 단위 아님·null', () => {
    for (const h of [-1, 0, '2', 1.3, null, NaN]) {
      const p = clone(OK_PLAN);
      p.days[1].sessions[0].hours = h;
      const r = r1(p);
      // 이상치 세션은 합산에서 빠지므로 b 의 합계 부족(R4)도 함께 잡힘
      assert.ok(rules(r).includes(RULE.HOURS_MISMATCH), `hours=${String(h)}`);
    }
  });
  test('taskId 가 문자열 아님', () => {
    const p = clone(OK_PLAN);
    p.days[0].sessions[0].taskId = 1;
    r1(p);
  });
  test('같은 날 같은 과제 세션 중복', () => {
    r1({ days: [{ date: day(0), sessions: [{ taskId: 'a', hours: 2 }, { taskId: 'a', hours: 2 }] },
      { date: day(2), sessions: [{ taskId: 'b', hours: 2 }] }] });
  });
});

describe('R2 AFTER_DEADLINE (마감 당일 포함 금지)', () => {
  test('마감 당일 배정', () => {
    const p = { days: [
      { date: day(0), sessions: [{ taskId: 'a', hours: 4 }] },
      { date: day(3), sessions: [{ taskId: 'b', hours: 2 }] }, // day(3) = 마감일
    ] };
    const r = validatePlan(p, CTX);
    assert.deepEqual(rules(r), [RULE.AFTER_DEADLINE]);
    assert.match(r.violations[0].message, /'과제 b'\(b\)을 11\/27\(금\)에 2시간 배정함 — 마감 11\/27\(금\) 당일 또는 이후/);
  });
  test('마감 이후 배정', () => {
    const p = clone(OK_PLAN);
    p.days[1].date = day(5);
    assert.deepEqual(rules(validatePlan(p, CTX)), [RULE.AFTER_DEADLINE]);
  });
});

describe('R3 DAILY_OVER', () => {
  test('가용 0시간인 날에 배정', () => {
    const p = clone(OK_PLAN);
    p.days[1].date = day(1); // 내일 = 0h
    const r = validatePlan(p, CTX);
    assert.deepEqual(rules(r), [RULE.DAILY_OVER]);
    assert.match(r.violations[0].message, /배정 2시간 > 가용 0시간 \(2시간 초과\)/);
  });
  test('여러 과제 합이 하루 시간을 넘음', () => {
    const p = { days: [{ date: day(0), sessions: [{ taskId: 'a', hours: 4 }, { taskId: 'b', hours: 2 }] }] };
    const r = validatePlan(p, CTX);
    assert.deepEqual(rules(r), [RULE.DAILY_OVER]);
    assert.match(r.violations[0].message, /6시간 > 가용 4시간/);
  });
});

describe('R4 HOURS_MISMATCH', () => {
  test('부족·초과·계획에서 빠진 과제', () => {
    const short = clone(OK_PLAN); short.days[1].sessions[0].hours = 1.5;
    assert.match(validatePlan(short, CTX).violations[0].message, /0.5시간 부족/);

    const missing = { days: [{ date: day(0), sessions: [{ taskId: 'a', hours: 4 }] }] };
    const r = validatePlan(missing, CTX);
    assert.deepEqual(rules(r), [RULE.HOURS_MISMATCH]);
    assert.match(r.violations[0].message, /'과제 b'\(b\) 배정 합계 0시간 ≠ 예상 2시간/);

    const over = clone(OK_PLAN);
    over.days[1].sessions[0].hours = 3; // 하루 4h 이내라 R3 아님
    assert.match(validatePlan(over, CTX).violations[0].message, /1시간 초과/);
  });
});

describe('R5 OUT_OF_RANGE', () => {
  test('오늘 이전 날짜에 배정', () => {
    const p = clone(OK_PLAN);
    p.days[1].date = day(-1);
    const r = validatePlan(p, CTX);
    assert.deepEqual(rules(r), [RULE.OUT_OF_RANGE]);
    assert.match(r.violations[0].message, /오늘\(11\/24\(화\)\) 이전 날짜/);
  });
  test('목록에 없는 taskId: 위반 + 합산 제외', () => {
    const p = clone(OK_PLAN);
    p.days[1].sessions.push({ taskId: 'ghost', hours: 2 });
    const r = validatePlan(p, CTX);
    // ghost 2h 가 합산됐다면 그날 4h(=가용 4h)라 R3 는 없음. 핵심은 R5 하나만 나오는 것
    assert.deepEqual(rules(r), [RULE.OUT_OF_RANGE]);
  });
});

test('여러 위반이 섞이면 규칙별 개수 집계', () => {
  const p = { days: [
    { date: day(-1), sessions: [{ taskId: 'a', hours: 1 }] },          // R5
    { date: day(1), sessions: [{ taskId: 'a', hours: 3 }] },           // R3 (0h)
    { date: day(4), sessions: [{ taskId: 'b', hours: 2 }, { taskId: 'x', hours: 1 }] }, // R2, R5
  ] };
  const r = validatePlan(p, CTX);
  assert.deepEqual(r.counts, {
    [RULE.OUT_OF_RANGE]: 2, [RULE.AFTER_DEADLINE]: 1, [RULE.DAILY_OVER]: 1,
  });
});

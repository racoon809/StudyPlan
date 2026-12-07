// 입력 검사(INVALID_INPUT) — EDF 증명의 전제 조건을 여기서 강제
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateInput } from '../src/validator/validate.js';
import { loadDemo, task, settings, day } from './helpers.js';

const fields = (r) => r.errors.map((e) => e.field);

test('시연 데이터는 통과', () => {
  for (const f of ['demo-tasks.json', 'demo-infeasible.json']) {
    const { tasks, settings: s } = loadDemo(f);
    assert.deepEqual(validateInput(tasks, s), { ok: true, errors: [] }, f);
  }
});

test('중복 taskId', () => {
  const r = validateInput([task('a', day(3), 1), task('a', day(4), 1)], settings());
  assert.equal(r.ok, false);
  assert.match(r.errors[0].message, /중복된 taskId: a/);
});

test('예상 시간 이상치: 음수·0·문자열·0.5 단위 아님·NaN·null·Infinity', () => {
  for (const bad of [-1, 0, '2', 1.3, NaN, null, Infinity, undefined]) {
    const r = validateInput([task('a', day(3), bad)], settings());
    assert.equal(r.ok, false, `estimatedHours=${String(bad)}`);
    assert.deepEqual(fields(r), ['tasks[0].estimatedHours']);
  }
  assert.equal(validateInput([task('a', day(3), 0.5)], settings()).ok, true);
});

test('잘못된 마감일 형식·없는 날짜·지난 마감', () => {
  for (const bad of ['2026-02-30', '2026-12-5', '12/05', '', null]) {
    assert.equal(validateInput([task('a', bad, 1)], settings()).ok, false, `deadline=${bad}`);
  }
  const past = validateInput([task('a', day(-1), 1)], settings());
  assert.match(past.errors[0].message, /이미 지났습니다/);
  // 마감이 오늘인 것은 입력 오류가 아니라 INFEASIBLE 로 처리 (feasibility.test 참고)
  assert.equal(validateInput([task('a', day(0), 1)], settings()).ok, true);
});

test('중요도 범위', () => {
  for (const bad of [0, 6, 2.5, '3']) {
    assert.equal(validateInput([task('a', day(3), 1, { importance: bad })], settings()).ok, false, `importance=${bad}`);
  }
});

test('settings 이상치: 하루 시간·예외 날짜·예외 시간', () => {
  assert.equal(validateInput([task('a', day(3), 1)], settings({ dailyHours: 25 })).ok, false);
  assert.equal(validateInput([task('a', day(3), 1)], settings({ dailyHours: -1 })).ok, false);
  assert.equal(validateInput([task('a', day(3), 1)], settings({ overrides: { '2026-02-30': 1 } })).ok, false);
  assert.equal(validateInput([task('a', day(3), 1)], settings({ overrides: { [day(1)]: 0.3 } })).ok, false);
  assert.equal(validateInput([task('a', day(3), 1)], settings({ overrides: { [day(1)]: 0 } })).ok, true, '0h 예외는 정상');
  assert.equal(validateInput([task('a', day(3), 1)], { ...settings(), today: '2026/11/24' }).ok, false);
});

test('빈 목록·형식 오류', () => {
  assert.equal(validateInput([], settings()).ok, false);
  assert.equal(validateInput(null, settings()).ok, false);
  assert.equal(validateInput([task('a', day(3), 1)], null).ok, false);
  assert.equal(validateInput(['not-an-object'], settings()).ok, false);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isValidDate, addDays, dateRange, weekdayKo, lastStudyDay,
  availableHours, capacityUntil, isPositiveHalfHour, buildCalendar,
} from '../src/utils/date.js';

const demo = JSON.parse(fs.readFileSync(new URL('../../data/demo-tasks.json', import.meta.url)));
const S = demo.settings;

test('엄격한 날짜 형식', () => {
  assert.equal(isValidDate('2026-11-24'), true);
  assert.equal(isValidDate('2026-02-30'), false); // 없는 날짜
  assert.equal(isValidDate('2026-1-5'), false);   // 자릿수 불일치
  assert.equal(isValidDate('12/05'), false);
  assert.equal(isValidDate(null), false);
});

test('요일 · 월 경계', () => {
  assert.equal(weekdayKo('2026-11-24'), '화');
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-11-24', 10), '2026-12-04');
  assert.equal(weekdayKo('2026-12-04'), '금');
});

test('dateRange 양 끝 포함, 역순이면 빈 배열', () => {
  assert.equal(dateRange('2026-11-24', '2026-11-30').length, 7);
  assert.deepEqual(dateRange('2026-12-02', '2026-12-01'), []);
});

test('C-1 마감 전날까지만', () => {
  assert.equal(lastStudyDay('2026-12-01'), '2026-11-30');
});

test('C-3 기본값 + 예외(0 포함)', () => {
  assert.equal(availableHours('2026-11-25', S), 4);
  assert.equal(availableHours('2026-11-29', S), 0);
  assert.equal(availableHours('2026-12-03', S), 1);
});

test('가용 시간 총합', () => {
  // 11/24~11/27: 4일 x 4h
  assert.equal(capacityUntil('2026-11-27', S), 16);
  // 11/24~12/07: 14일 x 4h - 4(11/29) - 3(12/03)
  assert.equal(capacityUntil('2026-12-07', S), 49);
  assert.equal(capacityUntil('2026-11-23', S), 0); // 오늘 이전
});

test('C-2 0.5시간 단위 양수', () => {
  assert.equal(isPositiveHalfHour(1.5), true);
  assert.equal(isPositiveHalfHour(2), true);
  assert.equal(isPositiveHalfHour(1.3), false);
  assert.equal(isPositiveHalfHour(0), false);
  assert.equal(isPositiveHalfHour('2'), false); // 문자열 숫자도 거부
});

test('buildCalendar', () => {
  const cal = buildCalendar(S, '2026-11-30');
  assert.equal(cal.length, 7);
  assert.deepEqual(cal[5], { date: '2026-11-29', weekday: '일', hours: 0 });
});

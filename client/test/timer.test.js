import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY, start, stop, remove, hoursOnDate, hoursByTitle, sanitize, load, save, localDate, MIN_MS } from '../src/lib/timer.js';

const T0 = new Date(2026, 11, 8, 9, 0).getTime();   // 12/8 09:00 (로컬)
const H = 3_600_000;

test('1분 미만은 저장하지 않는다 (실수로 누른 클릭)', () => {
  const s = start(EMPTY, { title: '운영체제' }, T0);
  const { state, dropped } = stop(s, T0 + MIN_MS - 1);
  assert.equal(dropped, true);
  assert.deepEqual(state, EMPTY);
});

test('시작→정지 1건 = 실제 경과 시간, 날짜는 실제 시작일', () => {
  const { state } = stop(start(EMPTY, { title: ' 운영체제 ' }, T0), T0 + 1.5 * H);
  assert.equal(state.records.length, 1);
  assert.equal(state.records[0].taskTitle, '운영체제');
  assert.equal(state.records[0].date, localDate(T0));
  assert.equal(hoursOnDate(state.records, localDate(T0)), 1.5);
  assert.equal(hoursOnDate(state.records, '2026-11-24'), 0);   // 앱의 '오늘'로 옮겨 적지 않음
});

test('재는 중에 다시 시작해도 하나만 잰다', () => {
  const a = start(EMPTY, { title: 'A' }, T0);
  assert.equal(start(a, { title: 'B' }, T0 + 1000), a);
});

test('제목별 누적, 과제 없는 기록은 순공부에만 포함', () => {
  let s = EMPTY;
  for (const [t, from, h] of [['A', 0, 1], ['B', 2, 0.5], ['A', 3, 0.5], [null, 4, 1]]) s = stop(start(s, t && { title: t }, T0 + from * H), T0 + (from + h) * H).state;
  const m = hoursByTitle(s.records);
  assert.equal(m.get('A'), 1.5); assert.equal(m.get('B'), 0.5); assert.equal(m.size, 2);
  assert.equal(hoursOnDate(s.records, localDate(T0)), 3);
  assert.equal(remove(s, s.records[0].id).records.length, 3);
});

test('깨진 저장값·1분 미만 기록은 버린다', () => {
  assert.deepEqual(sanitize('x'), EMPTY);
  const ok = { id: 'a', start: T0, end: T0 + H, date: '2026-12-08' };
  const s = sanitize({ records: [ok, { start: T0, end: T0 + 10 }, { foo: 1 }], running: { nope: 1 } });
  assert.deepEqual(s, { running: null, records: [ok] });
});

test('저장소가 없거나 오류여도 앱이 죽지 않는다', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(load(bad), EMPTY);
  assert.equal(save(EMPTY, bad), false);
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = stop(start(EMPTY, { title: 'A' }, T0), T0 + H).state;
  save(s, st); assert.deepEqual(load(st), s);
});

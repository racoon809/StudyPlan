import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGuest, saveGuest, clearGuest, hasGuestData, GUEST_KEY } from '../src/lib/guest.js';
import { STORE_KEY } from '../src/lib/timer.js';

const mem = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const S = { today: '2026-11-24', dailyHours: 4, overrides: {} };

test('처음 온 비회원: 빈 일정 + 기본 설정', () => {
  const g = loadGuest(S, mem());
  assert.deepEqual(g.tasks, []); assert.deepEqual(g.settings, S); assert.equal(hasGuestData(g), false);
});

test('비회원 일정은 새로고침 뒤에도 남고, 승계 후에는 비워진다', () => {
  const st = mem();
  saveGuest({ tasks: [{ id: 't1', title: 'A' }], settings: { ...S, dailyHours: 3 } }, st);
  st.setItem(STORE_KEY, JSON.stringify({ running: null, records: [{ id: 'r1', start: 0, end: 3_600_000, date: '2026-12-01' }] }));
  const g = loadGuest(S, st);
  assert.equal(g.tasks.length, 1); assert.equal(g.settings.dailyHours, 3); assert.equal(g.timer.records.length, 1);
  assert.equal(hasGuestData(g), true);
  clearGuest(st);
  assert.equal(st.m.has(GUEST_KEY), false); assert.equal(st.m.has(STORE_KEY), false);
  assert.equal(hasGuestData(loadGuest(S, st)), false);
});

test('깨진 저장값이어도 죽지 않는다', () => {
  const st = mem(); st.setItem(GUEST_KEY, '{oops');
  assert.deepEqual(loadGuest(S, st).tasks, []);
});

import { defaultSettings, rollToday } from '../src/lib/guest.js';

test('처음 온 사람의 오늘 = 실제 날짜, 데모 예외 날짜는 따라오지 않는다', () => {
  assert.deepEqual(defaultSettings('2026-12-08'), { today: '2026-12-08', dailyHours: 4, overrides: {} });
});

test('저장된 오늘이 과거면 실제 날짜로, 미래·같은 날은 그대로', () => {
  const old = { today: '2026-11-24', dailyHours: 3, overrides: { '2026-12-10': 0 } };
  assert.deepEqual(rollToday(old, '2026-12-08'), { settings: { ...old, today: '2026-12-08' }, rolled: true });
  assert.equal(rollToday({ ...old, today: '2026-12-20' }, '2026-12-08').rolled, false);
  assert.equal(rollToday({ ...old, today: '2026-12-08' }, '2026-12-08').rolled, false);
  assert.equal(rollToday(null, '2026-12-08').settings.today, '2026-12-08');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPref, savePref, resolve, apply, watchSystem, THEME_KEY } from '../src/lib/theme.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('기본값은 시스템 따름, 엉뚱한 저장값도 시스템으로', () => {
  assert.equal(loadPref(mem()), 'system');
  const s = mem(); s.setItem(THEME_KEY, 'purple');
  assert.equal(loadPref(s), 'system');
});

test('저장한 선택을 다시 읽는다, 저장소 오류에도 죽지 않는다', () => {
  const s = mem(); savePref('dark', s);
  assert.equal(loadPref(s), 'dark');
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadPref(bad), 'system');
  assert.equal(savePref('light', bad), false);
});

test('시스템 따름이면 OS 설정, 직접 고르면 OS 설정 무시', () => {
  assert.equal(resolve('system', true), 'dark');
  assert.equal(resolve('system', false), 'light');
  assert.equal(resolve('light', true), 'light');
  assert.equal(resolve('dark', false), 'dark');
});

test('적용 = html 에 data-theme 와 color-scheme', () => {
  const root = { dataset: {}, style: {} };
  apply('dark', root);
  assert.deepEqual([root.dataset.theme, root.style.colorScheme], ['dark', 'dark']);
});

test('OS 설정 변경을 듣고, 해제할 수 있다', () => {
  let h = null; let removed = false;
  const mm = () => ({ addEventListener: (_, f) => { h = f; }, removeEventListener: () => { removed = true; } });
  const seen = [];
  const off = watchSystem((d) => seen.push(d), mm);
  h({ matches: true }); h({ matches: false });
  off();
  assert.deepEqual(seen, [true, false]);
  assert.equal(removed, true);
});

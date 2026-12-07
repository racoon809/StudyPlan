import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SAVE_DELAY, saveDelay, scheduleSave } from '../src/lib/autosave.js';

// setTimeout 대신 "몇 ms 로 예약됐는지"만 기록하는 가짜 타이머
const fakeTimer = () => {
  const calls = [];
  return { calls, setTimer: (fn, ms) => { calls.push({ fn, ms }); return calls.length; }, clearTimer: (id) => { calls[id - 1].cleared = true; } };
};

test('지연 값: 타이머 변경 0ms, 일정 편집 600ms', () => {
  assert.deepEqual(SAVE_DELAY, { urgent: 0, edit: 600 });
  assert.equal(saveDelay(true), 0);
  assert.equal(saveDelay(false), 600);
});

test('계산한 delay 가 그대로 setTimeout 에 들어간다 (예전: 600 고정 버그)', () => {
  const t = fakeTimer();
  const a = scheduleSave({ urgent: true, run: () => {}, ...t });
  const b = scheduleSave({ urgent: false, run: () => {}, ...t });
  assert.equal(a.delay, 0);
  assert.equal(t.calls[0].ms, 0, '타이머 시작·정지 저장이 0ms 로 예약돼야 함');
  assert.equal(b.delay, 600);
  assert.equal(t.calls[1].ms, 600);
});

test('cancel 은 그 예약만 취소한다 (다음 변경이 오면 이전 묶음 저장은 버림)', () => {
  const t = fakeTimer();
  const a = scheduleSave({ urgent: false, run: () => {}, ...t });
  scheduleSave({ urgent: true, run: () => {}, ...t });
  a.cancel();
  assert.equal(t.calls[0].cleared, true);
  assert.equal(t.calls[1].cleared, undefined);
});

test('실제 setTimeout: urgent 저장은 600ms 를 기다리지 않고 실행된다', async () => {
  const t0 = Date.now();
  const ran = await new Promise((res) => scheduleSave({ urgent: true, run: () => res(Date.now() - t0) }));
  assert.ok(ran < 300, `urgent 저장이 ${ran}ms 뒤에 실행됨`);
});

test('App.jsx 는 저장 예약에 scheduleSave 를 쓰고, 600 을 직접 넣지 않는다', () => {
  const src = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(src, /scheduleSave\(\{\s*urgent/);
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), /setTimeout\([\s\S]*?,\s*600\s*\)/, '주석이 아닌 코드에 setTimeout(…, 600) 이 남아 있음');
});

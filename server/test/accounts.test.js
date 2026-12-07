// 계정·승계 테스트: 순수 규칙(병합·해시) + API 흐름 전체 (메모리 저장소, 실제 HTTP)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { createStore } from '../src/accounts/store.js';
import { createLimiter } from '../src/routes/auth.js';
import { mergeDocs } from '../src/accounts/merge.js';
import { cleanDoc, emptyDoc } from '../src/accounts/doc.js';
import { hashPassword, verifyPassword } from '../src/accounts/password.js';

const T = (id, title, deadline, h = 2) => ({ id, title, type: 'assignment', deadline, estimatedHours: h, importance: 3 });
const R = (start, title = 'A') => ({ id: `r${start}`, taskTitle: title, start, end: start + 3_600_000, date: '2026-12-01' });
const S = { today: '2026-11-24', dailyHours: 4, overrides: { '2026-11-29': 0 } };
const doc = (tasks, settings = S, records = []) => ({ tasks, settings, timer: { running: null, records } });

// ── 순수 규칙 ─────────────────────────────────────────────
test('승계: 새 계정이면 비회원 데이터가 그대로 (설정 포함)', () => {
  const g = doc([T('t1', '알고리즘', '2026-11-28')], S, [R(1)]);
  const { doc: d, report } = mergeDocs(emptyDoc(), g);
  assert.deepEqual(d.tasks, g.tasks);
  assert.deepEqual(d.settings, S);
  assert.equal(d.timer.records.length, 1);
  assert.deepEqual(report, { addedTasks: 1, duplicateTasks: 0, addedRecords: 1, settingsFrom: 'guest' });
});

test('승계: 기존 계정과 합칠 때 번호 겹치지 않게, 같은 일정(제목+마감)은 한 번만', () => {
  const a = doc([T('t1', '알고리즘', '2026-11-28'), T('t2', 'OS', '2026-12-04')], { ...S, dailyHours: 3 }, [R(1)]);
  const g = doc([T('t1', ' 알고리즘 ', '2026-11-28'), T('t2', 'HCI', '2026-12-02')], { ...S, overrides: { '2026-11-29': 2, '2026-12-03': 1 } }, [R(1), R(2)]);
  const { doc: d, report } = mergeDocs(a, g);
  assert.deepEqual(d.tasks.map((t) => [t.id, t.title]), [['t1', '알고리즘'], ['t2', 'OS'], ['t3', 'HCI']]);
  assert.equal(d.settings.dailyHours, 3);                                         // 계정 설정 유지
  assert.deepEqual(d.settings.overrides, { '2026-11-29': 0, '2026-12-03': 1 });   // 계정 값 우선, 없는 날짜만 추가
  assert.equal(d.timer.records.length, 2);
  assert.deepEqual(report, { addedTasks: 1, duplicateTasks: 1, addedRecords: 1, settingsFrom: 'account' });
});

test('승계는 멱등: 같은 비회원 데이터를 두 번 합쳐도 늘지 않는다', () => {
  const g = doc([T('t1', 'HCI', '2026-12-02')], S, [R(5)]);
  const once = mergeDocs(doc([T('t1', 'OS', '2026-12-04')]), g).doc;
  const twice = mergeDocs(once, g).doc;
  assert.deepEqual(twice, once);
});

test('문서 정리: 모르는 필드 제거, 잘못된 기록 버림, 너무 크면 거절', () => {
  const { doc: d } = cleanDoc({ tasks: [{ ...T('t1', 'x', '2026-12-01'), secret: 1, type: 'hack' }], timer: { records: [R(1), { start: 5, end: 1 }] }, extra: 1 });
  assert.equal(d.tasks[0].secret, undefined);
  assert.equal(d.tasks[0].type, 'assignment');
  assert.equal(d.timer.records.length, 1);
  assert.match(cleanDoc({ tasks: Array.from({ length: 201 }, (_, i) => T(`t${i}`, 'x', '2026-12-01')) }).error, /최대 200/);
});

test('비밀번호: 원문이 저장되지 않고, 맞을 때만 통과', async () => {
  const h = await hashPassword('correct horse');
  assert.ok(!h.includes('correct horse'));
  assert.equal(await verifyPassword('correct horse', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
  assert.notEqual(h, await hashPassword('correct horse'));   // 소금(salt)이 달라 해시도 다름
});

// ── API 흐름 ─────────────────────────────────────────────
let server; let base; let store;
before(async () => {
  store = createStore(null);
  server = createApp({ store, limiter: createLimiter() }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

// 쿠키를 기억하는 아주 작은 클라이언트 (브라우저 흉내)
const client = () => {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }, body: body && JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = /Max-Age=0/.test(sc) ? '' : sc.split(';')[0];
    return { status: res.status, body: res.status === 204 ? null : await res.json(), setCookie: sc };
  };
  return { call, get cookie() { return cookie; } };
};

test('API: 비회원 데이터를 들고 가입 → 계정에 그대로 승계, 쿠키는 HttpOnly·SameSite', async () => {
  const c = client();
  const guest = doc([T('t1', '알고리즘', '2026-11-28'), T('t2', 'OS', '2026-12-04', 10)], S, [R(100)]);
  const r = await c.call('POST', '/api/auth/signup', { email: 'Me@Test.com ', password: 'password123', guest });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.email, 'me@test.com');
  assert.equal(r.body.user.pw, undefined);                              // 해시도 응답에 안 나감
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /SameSite=Strict/);
  assert.deepEqual(r.body.merge, { addedTasks: 2, duplicateTasks: 0, addedRecords: 1, settingsFrom: 'guest' });
  const d = await c.call('GET', '/api/data');
  assert.deepEqual(d.body.data, guest);
  assert.equal((await c.call('GET', '/api/auth/me')).body.user.email, 'me@test.com');
});

test('API: 저장 → 로그아웃 → 다시 로그인하면 그대로, 로그아웃 상태에선 데이터 접근 불가', async () => {
  const c = client();
  await c.call('POST', '/api/auth/signup', { email: 'keep@test.com', password: 'password123' });
  const mine = doc([T('t1', '수정한 일정', '2026-12-01', 3)]);
  assert.equal((await c.call('PUT', '/api/data', { data: mine })).status, 200);
  assert.equal((await c.call('POST', '/api/auth/logout')).status, 204);
  assert.equal((await c.call('GET', '/api/auth/me')).body.user, null);
  assert.equal((await c.call('GET', '/api/data')).status, 401);
  const r = await c.call('POST', '/api/auth/login', { email: 'keep@test.com', password: 'password123' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, mine);
  assert.equal(r.body.merge, null);                                     // 합치기를 고르지 않으면 계정 데이터만
});

test('API: 로그인하면서 이 기기 비회원 데이터 합치기 (선택)', async () => {
  const c = client();
  await c.call('POST', '/api/auth/signup', { email: 'merge@test.com', password: 'password123', guest: doc([T('t1', 'OS', '2026-12-04')]) });
  await c.call('POST', '/api/auth/logout');
  const r = await c.call('POST', '/api/auth/login', { email: 'merge@test.com', password: 'password123', mergeGuest: true,
    guest: doc([T('t1', 'OS', '2026-12-04'), T('t2', 'HCI', '2026-12-02')]) });
  assert.deepEqual(r.body.data.tasks.map((t) => t.title), ['OS', 'HCI']);
  assert.equal(r.body.merge.duplicateTasks, 1);
  assert.deepEqual((await c.call('GET', '/api/data')).body.data.tasks.map((t) => t.id), ['t1', 't2']);   // 서버에도 저장됨
});

test('API: 입력 검사 — 이메일 형식, 비밀번호 길이, 중복 가입', async () => {
  const c = client();
  assert.equal((await c.call('POST', '/api/auth/signup', { email: 'nope', password: 'password123' })).status, 400);
  assert.equal((await c.call('POST', '/api/auth/signup', { email: 'a@b.co', password: 'short' })).status, 400);
  await c.call('POST', '/api/auth/signup', { email: 'dup@test.com', password: 'password123' });
  const r = await client().call('POST', '/api/auth/signup', { email: 'DUP@test.com', password: 'password123' });
  assert.equal(r.status, 409);
});

test('API: 틀린 비밀번호와 없는 이메일은 같은 답, 5번 틀리면 잠금', async () => {
  await client().call('POST', '/api/auth/signup', { email: 'lock@test.com', password: 'password123' });
  const a = await client().call('POST', '/api/auth/login', { email: 'nobody@test.com', password: 'x' });
  const b = await client().call('POST', '/api/auth/login', { email: 'lock@test.com', password: 'wrong-pass' });
  assert.deepEqual([a.status, a.body.message], [b.status, b.body.message]);
  for (let i = 0; i < 4; i += 1) await client().call('POST', '/api/auth/login', { email: 'lock@test.com', password: 'wrong-pass' });
  const locked = await client().call('POST', '/api/auth/login', { email: 'lock@test.com', password: 'password123' });
  assert.equal(locked.status, 429);                                     // 맞는 비밀번호여도 잠금 중
});

test('API: 회원탈퇴 — 비밀번호 재확인, 계정·데이터·세션 모두 삭제, 이후 로그인 불가', async () => {
  const c = client(); const other = client();
  await c.call('POST', '/api/auth/signup', { email: 'bye@test.com', password: 'password123', guest: doc([T('t1', 'A', '2026-12-01')], S, [R(9)]) });
  await other.call('POST', '/api/auth/login', { email: 'bye@test.com', password: 'password123' });   // 다른 기기 세션
  assert.equal((await c.call('DELETE', '/api/auth/account', { password: 'wrong-pass' })).status, 401);
  const r = await c.call('DELETE', '/api/auth/account', { password: 'password123' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.removed, { tasks: 1, records: 1, sessions: 2 });
  assert.equal(c.cookie, '');
  assert.equal((await other.call('GET', '/api/data')).status, 401);    // 다른 기기도 바로 끊김
  assert.equal((await client().call('POST', '/api/auth/login', { email: 'bye@test.com', password: 'password123' })).status, 401);
  assert.equal(store.findByEmail('bye@test.com'), null);
  assert.ok(!JSON.stringify(store._raw()).includes('bye@test.com'));
});

test('API: 로그인 없이 탈퇴·데이터 저장은 401, 잘못된 데이터는 400', async () => {
  const c = client();
  assert.equal((await c.call('DELETE', '/api/auth/account', { password: 'x' })).status, 401);
  assert.equal((await c.call('PUT', '/api/data', { data: doc([]) })).status, 401);
  await c.call('POST', '/api/auth/signup', { email: 'big@test.com', password: 'password123' });
  const big = doc(Array.from({ length: 201 }, (_, i) => T(`t${i}`, 'x', '2026-12-01')));
  assert.equal((await c.call('PUT', '/api/data', { data: big })).status, 400);
});

test('저장 파일: 다시 열어도 그대로, 세션 토큰 원문은 파일에 없음', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const file = path.join(dir, 'accounts.json');
  const s1 = createStore(file);
  const u = await s1.createUser('f@test.com', await hashPassword('password123'), doc([T('t1', 'A', '2026-12-01')]));
  const token = await s1.createSession(u.id);
  await s1.flush();
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(!text.includes(token));
  assert.ok(!text.includes('password123'));
  const s2 = createStore(file);
  assert.equal(s2.getSession(token).userId, u.id);
  assert.equal(s2.getData(u.id).doc.tasks[0].title, 'A');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('세션은 7일 뒤 만료', async () => {
  let t = 0; const s = createStore(null, { now: () => t });
  const u = await s.createUser('e@test.com', 'x', emptyDoc());
  const tok = await s.createSession(u.id);
  t = 6 * 864e5; assert.ok(s.getSession(tok));
  t = 8 * 864e5; assert.equal(s.getSession(tok), null);
});

// ── 점검(2026-11-25)에서 찾은 문제를 고정하는 테스트 ─────────────────
test('API: 허용 한도 안의 큰 데이터(타이머 기록 5000건)는 저장된다 (본문 크기 한도와 일치)', async () => {
  const c = client();
  await c.call('POST', '/api/auth/signup', { email: 'heavy@test.com', password: 'password123' });
  const recs = Array.from({ length: 5000 }, (_, i) => ({ ...R(1_700_000_000_000 + i * 7_200_000, '아주 긴 과제 이름이 들어간 기록'), id: `r${i}` }));
  const r = await c.call('PUT', '/api/data', { data: doc([T('t1', 'A', '2026-12-01')], S, recs) });
  assert.equal(r.status, 200);
  assert.equal((await c.call('GET', '/api/data')).body.data.timer.records.length, 5000);
});

test('API: 같은 이메일로 동시에 두 번 가입해도 계정은 하나', async () => {
  const [a, b] = await Promise.all([
    client().call('POST', '/api/auth/signup', { email: 'race@test.com', password: 'password123' }),
    client().call('POST', '/api/auth/signup', { email: 'race@test.com', password: 'password123' }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  assert.equal(Object.values(store._raw().users).filter((u) => u.email === 'race@test.com').length, 1);
});

test('승계: 제목이 빈 일정(작성 중)은 서로 다른 일정으로 보고 모두 남긴다', () => {
  const g = doc([T('t1', '', ''), T('t2', '', '')]);
  assert.equal(mergeDocs(emptyDoc(), g).doc.tasks.length, 2);
});

test('저장 실패(디스크 오류 등)는 500 으로 답하고 서버는 죽지 않는다', async () => {
  const broken = createStore(null);
  broken.setData = async () => { throw new Error('EACCES: 디스크 쓰기 실패 (테스트)'); };
  const srv = createApp({ store: broken, limiter: createLimiter() }).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const orig = console.error; console.error = () => {};
  try {
    const su = await fetch(`${url}/api/auth/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'disk@test.com', password: 'password123' }) });
    const cookie = su.headers.get('set-cookie').split(';')[0];
    const r = await fetch(`${url}/api/data`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ data: doc([]) }), signal: AbortSignal.timeout(3000) });
    assert.equal(r.status, 500);
    assert.equal((await fetch(`${url}/api/health`)).status, 200);          // 이후 요청도 정상
  } finally { console.error = orig; srv.close(); }
});

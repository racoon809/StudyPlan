// 회원 저장 시점 점검 (멘토 피드백: 저장 예약 setTimeout 에 계산된 delay 대신 600 이 고정으로 들어가던 버그)
// 창 종료 때의 마지막 저장(pagehide keepalive)과 분리해서 두 가지를 확인한다.
//   S1. 창을 닫지 않은 채로: 타이머 시작·정지 직후 PUT /api/data 가 "바로" 나가는가 (기준 300ms 이내, 고치기 전에는 약 600ms)
//       + 일정 편집은 여전히 0.6초 묶음인가 (550ms 이상)
//       + 창을 연 채로 서버(GET /api/data)에 이미 기록이 들어가 있는가  ← 종료 시 저장에 기대지 않았다는 증거
//   S2. 그다음 창(브라우저)을 닫았다가 다시 열면 총 공부 시간·기록 개수가 닫기 전과 같은가
// 실행: 서버를 mock 모드 + 임시 계정 파일로 켠 뒤  node save-timing.mjs   (README 참고)
import puppeteer from 'puppeteer-core';
import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:3001';
const PROFILE = path.join(os.tmpdir(), 'sp-e2e-save-timing'); fs.rmSync(PROFILE, { recursive: true, force: true });
const EMAIL = `timing${Date.now()}@test.kr`;
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let b, p, puts = [];
const fails = [];
const check = (ok, label, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label} — ${detail}`); if (!ok) fails.push(label); };

async function open() {
  b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'], userDataDir: PROFILE });
  p = await b.newPage(); await p.setViewport({ width: 1440, height: 1000 });
  await p.evaluateOnNewDocument(() => { const o = Date.now; window.__off = Number(localStorage.getItem('__off') || 0); Date.now = () => o() + window.__off; });
  puts = [];
  p.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith('/api/data')) puts.push(performance.now()); });
  await p.goto(BASE, { waitUntil: 'networkidle0' }); await w(500);
}
const adv = (min) => p.evaluate((m) => { window.__off += m * 60000; localStorage.setItem('__off', window.__off); }, min);
const btn = async (t) => { const [e] = await p.$$(`xpath///button[contains(., '${t}')]`); if (!e) throw new Error('no ' + t); await e.evaluate((x) => x.click()); };
const type = async (label, v) => { const [el] = await p.$$(`xpath///label[contains(., '${label}')]//input`); await el.click({ clickCount: 3 }); await el.type(v); };
const studied = () => p.$$eval('.sum-card', (c) => c[1].innerText.split('\n')[1]);
const recCount = () => p.$$eval('.timer-recs li', (l) => l.length);
const server = () => p.evaluate(async () => (await (await fetch('/api/data')).json()).data.timer);
// 클릭 → 첫 PUT 까지 걸린 시간 (ms)
async function timeToPut(action) {
  await w(800); const n = puts.length; const t0 = performance.now();
  await action();
  for (let i = 0; i < 40 && puts.length === n; i++) await w(25);
  return puts.length > n ? Math.round(puts[n] - t0) : Infinity;
}

await open();
await btn('로그인 · 가입'); await w(200); await btn('회원가입'); await w(200);
await type('이메일', EMAIL); await type('비밀번호', 'password123'); await type('비밀번호 확인', 'password123');
await btn('가입하고 데이터 옮기기'); await w(1000);

// ── S1: 창을 닫지 않은 상태 ──
const tStart = await timeToPut(() => btn('시작'));
check(tStart < 300, 'S1-a 타이머 시작 → 저장 요청', `${tStart}ms (기준 300ms 이내, 0.6초 고정 버그면 ~600ms)`);
await w(300); await adv(30);
const tStop = await timeToPut(() => btn('정지'));
check(tStop < 300, 'S1-b 타이머 정지 → 저장 요청', `${tStop}ms (기준 300ms 이내)`);
await w(500);
const srv = await server();
const uiCount = await recCount();
check(srv.running === null && srv.records.length === uiCount && uiCount === 1, 'S1-c 창을 연 채로 서버에 이미 저장됨',
  `서버 기록 ${srv.records.length}건 · 측정 중 ${srv.running ? '예' : '아니오'} / 화면 기록 ${uiCount}건`);
const tEdit = await timeToPut(() => btn('데모 과제'));
check(tEdit >= 550 && tEdit < 2000, 'S1-d 일정 편집 → 0.6초 묶음 저장 유지', `${tEdit}ms (기준 550ms 이상)`);
await w(800);

// ── S2: 창을 닫았다가 다시 열기 ──
const before = { studied: await studied(), count: await recCount() };
await b.close(); await open();
const after = { studied: await studied(), count: await recCount() };
check(before.studied === after.studied && before.count === after.count, 'S2 창 닫고 다시 열기 → 총 공부 시간·기록 개수 일치',
  `닫기 전 ${before.studied} · ${before.count}건 → 다시 연 뒤 ${after.studied} · ${after.count}건`);
await b.close();

console.log(fails.length ? `\n실패 ${fails.length}건: ${fails.join(', ')}` : '\n모두 통과');
process.exit(fails.length ? 1 : 0);

import puppeteer from 'puppeteer-core';
import os from 'node:os'; import path from 'node:path'; const BASE = process.env.BASE ?? 'http://localhost:3001';
import fs from 'node:fs';
const PROFILE = path.join(os.tmpdir(), 'sp-e2e-profile'); fs.rmSync(PROFILE, { recursive: true, force: true });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let b, p;
async function open() {
  b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'], userDataDir: PROFILE });
  p = await b.newPage(); await p.setViewport({ width: 1440, height: 1000 });
  // 시계를 앞당기는 장치 (1분 미만 기록 버림 규칙 때문에)
  await p.evaluateOnNewDocument(() => { const o = Date.now; window.__off = Number(localStorage.getItem('__off') || 0); Date.now = () => o() + window.__off; });
  await p.goto(BASE, { waitUntil: 'networkidle0' }); await w(500);
}
const close = async () => { await b.close(); };                       // 브라우저를 통째로 닫음
const adv = (min) => p.evaluate((m) => { window.__off += m * 60000; localStorage.setItem('__off', window.__off); }, min);
const btn = async (t) => { const [e] = await p.$$(`xpath///button[contains(., '${t}')]`); if (!e) throw new Error('no ' + t); await e.evaluate((x) => x.click()); await w(200); };
const type = async (label, v) => { const [el] = await p.$$(`xpath///label[contains(., '${label}')]//input`); await el.click({ clickCount: 3 }); await el.type(v); };
const card = () => p.$$eval('.sum-card', (c) => c[1].innerText.split('\n')[1]);
const what = () => p.$eval('.timer-what', (e) => e.innerText);

// ── 비회원 ──
await open();
await btn('시작'); await adv(30);
await p.reload({ waitUntil: 'networkidle0' }); await w(300);
console.log('G1 비회원 · 측정 중 새로고침 →', await what());
await close(); await open();
console.log('G2 비회원 · 측정 중 브라우저 종료·재실행 →', await what());
await btn('정지'); await w(100); await close(); await open();             // 정지 직후 바로 종료
console.log('G3 비회원 · 정지 직후 종료·재실행 → 순공부', await card(), '| 기록', (await p.$$('.timer-recs li')).length, '건');

// ── 회원 ──
await btn('로그인 · 가입'); await btn('회원가입');
await type('이메일', 'persist@test.kr'); await type('비밀번호', 'password123'); await type('비밀번호 확인', 'password123');
await btn('가입하고 데이터 옮기기'); await w(800);
console.log('M0 가입 직후 순공부', await card());
await btn('시작'); await w(50);                                          // 0.6초 묶음 저장 전에
await close(); await open();
console.log('M1 회원 · 시작 직후(0.05초) 종료·재실행 →', await what());
await btn('시작').catch(() => {}); await w(900); await adv(45); await w(50);
await btn('정지'); await w(50);                                          // 정지 직후 0.05초에 종료
await close(); await open();
console.log('M2 회원 · 정지 직후 종료·재실행 → 순공부', await card(), '| 기록', (await p.$$('.timer-recs li')).length, '건');
await close();

// M3: 일정 편집(0.6초 묶음 저장) 직후 탭 닫기 → pagehide 의 keepalive 로 살아남는가
await open();
await btn('데모 과제'); await w(1200);                                       // 회원 데이터에 데모 5개 저장
await p.evaluate(() => document.querySelector('details.list-details').open = true);
const before = await p.$$eval('table.tasks tbody tr', (r) => r.length);
const [x] = await p.$$('table.tasks button.icon'); await x.evaluate((e) => e.click()); await w(80);
await p.close({ runBeforeUnload: true });                                    // 탭만 닫기 (pagehide 발생)
await w(800);
p = await b.newPage(); await p.goto(BASE, { waitUntil: 'networkidle0' }); await w(600);
await p.evaluate(() => document.querySelector('details.list-details').open = true);
console.log('M3 회원 · 일정 삭제 0.08초 뒤 탭 닫기 → 다시 열면 일정', await p.$$eval('table.tasks tbody tr', (r) => r.length), '개 (삭제 전', before, ')');
await close();

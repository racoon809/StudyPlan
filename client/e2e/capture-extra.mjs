// README 추가 실행화면 캡처 (docs/images/11~17-*.png). capture-readme.mjs 와 같은 화면 크기·방식
//   서버를 mock 모드로 켜고 화면을 빌드한 뒤:  cd client/e2e && npm run capture:extra
//   문장 입력·목록·우선순위 근거·날짜 창·사전 검사 불가능·호출 실패·로그인 창
//   mock 고정 응답 화면이므로 실험 수치로 쓰지 않는다.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://localhost:3001';
const OUT = process.env.OUT ?? path.resolve(HERE, '../../docs/images');
fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 1360, height: 1180, deviceScaleFactor: 1 });
// 데모 데이터 기준일(2026-11-24)로 브라우저 시계를 맞춘다 (샘플 문장의 날짜가 '지난 날짜'로 보이지 않게)
await p.evaluateOnNewDocument(() => {
  const off = Date.parse('2026-11-24T10:00:00+09:00') - Date.now();
  const R = Date;
  class F extends R { constructor(...a) { super(...(a.length ? a : [R.now() + off])); } static now() { return R.now() + off; } }
  globalThis.Date = F;
});
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const hideBar = async (on) => {
  if (on) await p.addStyleTag({ content: '.vbar,.toast{visibility:hidden!important}' }).then((h) => h.evaluate((e) => e.id = 'cap-hide'));
  else await p.evaluate(() => document.getElementById('cap-hide')?.remove());
};
const shot = async (n, sel, { bar = false } = {}) => {
  const f = path.join(OUT, `${n}.png`);
  if (sel) {
    const el = typeof sel === 'string' ? await p.$(sel) : sel;
    if (!el) { console.log('없음:', n, sel); return; }
    if (!bar) await hideBar(true);
    await el.screenshot({ path: f });
    if (!bar) await hideBar(false);
  } else await p.screenshot({ path: f });
  console.log('저장:', path.relative(process.cwd(), f));
};
const click = async (t, root = '') => {
  const els = await p.$$(`xpath/${root || '/'}/button[contains(., '${t}')]`);
  if (!els.length) throw new Error('버튼 없음: ' + t);
  await els[0].evaluate((e) => e.click());
};
const scen = async (id) => {
  await p.evaluate(() => { const d = document.querySelector('details.adv'); if (d) d.open = true; });
  const sels = await p.$$('details.adv select');
  if (sels.length) await sels[sels.length - 1].select(id).catch(() => {});
  await p.evaluate(() => { const d = document.querySelector('details.adv'); if (d) d.open = false; });
};
const gen = async () => { await click('AI 학습 계획 생성'); for (let i = 0; i < 80; i++) { await w(250); if (!(await p.$('.vbar.wait'))) break; } await w(400); };

await p.goto(BASE, { waitUntil: 'networkidle0' });
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('studyplan.theme', 'light'); });
await p.reload({ waitUntil: 'networkidle0' }); await w(400);

// A) 문장으로 입력 → AI로 표 만들기 (확인이 필요한 값 경고)
await click('문장으로 입력 (AI)'); await w(300);
await click('샘플 문장'); await w(200);
await scen('default');
await click('AI로 표 만들기'); await w(1200);
const inputCard = (await p.$$('xpath///section[contains(@class,"card")][.//h2[contains(., "일정 입력")]]'))[0];
await shot('11-sentence-parse', inputCard);
// B) 목록 표: 노란 칸(AI가 추정한 값)
await p.evaluate(() => { const d = document.querySelector('details.list-details'); if (d) d.open = true; }); await w(300);
await shot('12-task-table', 'details.list-details');
await p.evaluate(() => { const d = document.querySelector('details.list-details'); if (d) d.open = false; });

// C) 문장으로 만든 과제로 계획 생성 → 우선순위와 근거(reasonCheck 대조)
await scen('default'); await gen();
await p.evaluate(() => { const d = document.querySelector('details.prio-details'); if (d) d.open = true; }); await w(300);
await shot('13-priority-reason', '.ai-panel');
await p.evaluate(() => { const d = document.querySelector('details.prio-details'); if (d) d.open = false; });

// D) 날짜 창: 달력 날짜를 눌러 그날 계획·일정 확인·추가
await click('데모 과제'); await w(400); await scen('retry-pass'); await gen();
const cell = await p.$('.mcal-d .sess-chip');
if (cell) { await cell.evaluate((e) => e.closest('.mcal-d').click()); await w(400); await shot('14-day-dialog', '.dialog'); await p.keyboard.press('Escape'); await w(300); }
if (await p.$('.overlay')) await p.$eval('.overlay', (e) => e.click()).catch(() => {});
await w(200);

await click('문장으로 입력 (AI)'); await w(300);   // 문장 입력 칸 닫기
// E) 사전 검사: 시간이 부족해 계획을 만들 수 없는 경우 (AI 호출 0회)
await click('불가능 사례'); await w(400); await scen('default'); await gen();
await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
await shot('15-infeasible');

// F) AI 호출 실패 (429)
await click('데모 과제'); await w(400); await scen('llm-error'); await gen();
await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
await shot('16-llm-error');

// G) 로그인·회원가입 창
await click('로그인 · 가입'); await w(400);
await shot('17-account-dialog', '.dialog.account');

console.log('화면 오류:', errs.length ? errs : '없음');
await b.close();

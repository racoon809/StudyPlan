// README 용 화면 캡처 (docs/images/*.png)
//   서버를 mock 모드로 켜고 화면을 빌드한 뒤:  cd client/e2e && npm run capture
//   live 화면으로 바꾸려면 서버를 LLM_MODE=live(또는 replay)로 켜고  SCENARIO=none  으로 실행한다 (mock 시나리오를 고르지 않음).
//   Windows: $env:SCENARIO="none"; npm run capture
//   기본은 mock 고정 응답(retry-pass: 1차 위반 → 2차 통과)이라 화면 숫자는 실험 결과가 아니다.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://localhost:3001';
const OUT = process.env.OUT ?? path.resolve(HERE, '../../docs/images');
const PREFIX = process.env.PREFIX ?? '';
const SCENARIO = (process.env.SCENARIO ?? 'retry-pass') === 'none' ? '' : (process.env.SCENARIO ?? 'retry-pass');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
fs.mkdirSync(OUT, { recursive: true });

const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 1360, height: 1180, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const want = (n) => !ONLY || ONLY.includes(n);
const file = (n) => path.join(OUT, `${PREFIX}${n}.png`);
const shot = async (n, sel) => {
  if (!want(n)) return;
  if (sel) {
    const el = await p.$(sel); if (!el) { console.log('없음:', sel); return; }
    // 화면 아래에 떠 있는 상태 바·알림이 다른 영역을 가리지 않게 잠시 숨긴다 (상태 바 자체를 찍을 때는 그대로)
    const hide = sel !== '.vbar';
    if (hide) await p.addStyleTag({ content: '.vbar,.toast{visibility:hidden!important}' }).then((h) => h.evaluate((e) => e.id = 'cap-hide'));
    await el.screenshot({ path: file(n) });
    if (hide) await p.evaluate(() => document.getElementById('cap-hide')?.remove());
  }
  else await p.screenshot({ path: file(n) });
  console.log('저장:', path.relative(process.cwd(), file(n)));
};
const click = async (t, root = '') => {
  const els = await p.$$(`xpath/${root || '/'}/button[contains(., '${t}')]`);
  if (!els.length) throw new Error('버튼 없음: ' + t);
  await els[0].evaluate((e) => e.click());
};
const scen = async (id) => {
  await p.evaluate(() => { const d = document.querySelector('details.adv'); if (d) d.open = true; });
  const sels = await p.$$('details.adv select');
  if (sels.length && id) await sels[sels.length - 1].select(id).catch(() => {});
  await p.evaluate(() => { const d = document.querySelector('details.adv'); if (d) d.open = false; });
};
const gen = async () => { await click('AI 학습 계획 생성'); for (let i = 0; i < 80; i++) { await w(250); if (!(await p.$('.vbar.wait'))) break; } await w(400); };
const theme = async (t) => { await p.evaluate((v) => { localStorage.setItem('studyplan.theme', v); }, t); };

// 1) 첫 접속: 시작 안내 + 빈 달력 안내 문구
await p.goto(BASE, { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear()); await theme('light');
await p.reload({ waitUntil: 'networkidle0' }); await w(400);
await shot('01-first-visit');

// 2) 데모 과제 → 계획 생성 (mock: 1차 위반 → 재요청 → 2차 통과)
await click('데모 과제'); await w(400);
await scen(SCENARIO); await gen();
await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
await shot('02-plan-passed');

// 3) 검증 상세: 시도별 로그 + "바뀐 곳"
await p.$eval('.detail-toggle', (e) => e.click()); await w(300);
await shot('04-verify-detail', '#verify-detail');

// 4) 1차 시도 보기: 위반이 걸린 날짜가 달력에 표시됨
const att = await p.$$('xpath///*[@id="verify-detail"]//*[contains(@class,"attempt")][contains(., "1차")]');
if (att.length) {
  await att[0].click(); await w(400);
  await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
  await shot('05-attempt1-violation', '.mcal-card');
  await att[0].click(); await w(300);
}
await p.$eval('.detail-toggle', (e) => e.click()).catch(() => {}); await w(200);

// 5) 순공부 타이머: 측정 후 기록
await p.evaluate(() => window.scrollTo(0, 0));
const sel = await p.$('.timer select');
if (sel) {
  const opts = await p.$$eval('.timer select option', (o) => o.map((x) => [x.value, x.textContent]));
  const pick = opts.find(([v, t]) => v && t.includes('데이터베이스')) ?? opts.find(([v]) => v);
  await sel.select(pick[0]);
  await click('시작', "//section[contains(@class,'timer')]/"); await w(1500);
  await shot('06-timer-running', '.timer');
  await click('정지', "//section[contains(@class,'timer')]/"); await w(300);
}

// 6) 재계획 창: 실제 공부한 시간 반영
await click('실제 공부 반영해 다시 계획').catch(() => {}); await w(400);
await shot('07-replan-dialog', '.dialog.replan');
await p.keyboard.press('Escape'); await w(200);
if (await p.$('.dialog')) await click('닫기', "//div[contains(@class,'dialog')]").catch(() => {});

// 7) 끝내 통과하지 못할 때: 최소 위반 계획 + 참고용 EDF 대안
if (want('08-failed-edf') && SCENARIO) {
  await click('데모 과제'); await w(300); await scen('always-fail'); await gen();
  await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
  await shot('08-failed-edf', '.ai-panel');
}

// 8) 다크 모드 (같은 화면, 토큰 값만 다름)
if (want('09-dark')) {
  await p.evaluate(() => localStorage.clear()); await theme('dark'); await p.reload({ waitUntil: 'networkidle0' }); await w(300);
  await click('데모 과제'); await w(300); await scen(SCENARIO); await gen();
  await p.evaluate(() => window.scrollTo(0, 0)); await w(200);
  await shot('09-dark');
  await theme('light');
}

console.log('화면 오류:', errs.length ? errs : '없음');
await b.close();

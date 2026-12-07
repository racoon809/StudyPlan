import puppeteer from 'puppeteer-core';
import os from 'node:os'; const BASE = process.env.BASE ?? 'http://localhost:3001'; const OUT = process.env.OUT ?? os.tmpdir();
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 1000 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type()==='error' && errs.push(m.text()));
await p.goto(BASE, { waitUntil: 'networkidle0' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const click = async (t, root='') => { const els = await p.$$(`xpath/${root||'/'}/button[contains(., '${t}')]`); if(!els.length) throw new Error('no button '+t); await els[0].click(); };
const txt = async (sel) => (await p.$(sel)) ? (await p.$eval(sel, (e) => e.innerText.replace(/\s+/g,' '))) : '(없음)';
const scen = async (id) => { await p.evaluate(() => { const d=document.querySelector('details.adv'); if(d) d.open=true; }); await p.select('details.adv select:nth-of-type(1)', id).catch(()=>{}); const sels = await p.$$('details.adv select'); await sels[sels.length-1].select(id); };
const gen = async () => { await click('AI 학습 계획 생성'); for (let i=0;i<40;i++){ await w(250); if(!(await p.$('.vbar.wait'))) break; } await w(300); };
const shot = (n) => p.screenshot({ path: `${OUT}/stage2-verify-${Date.now()}.png`, fullPage: true });

await click('데모 과제'); await w(400);
console.log('패널(생성 전):', await txt('.ai-panel'));
console.log('바(생성 전):', await txt('.vbar'));
await scen('retry-pass'); await gen();
console.log('\n[PASSED] 바:', await txt('.vbar'));
console.log('라벨:', await txt('.overlay-label'), '| 칩 수:', (await p.$$('.sess-chip')).length, '| 빨간칸:', (await p.$$('.mcal-d.viol')).length);
console.log('패널:', (await txt('.ai-panel')).slice(0,220));
await shot('passed');
// 1차 시도 클릭
// 검증 상세는 기본으로 접혀 있다 (점진적 공개) → 펼친 뒤 시도를 누른다
console.log('상세 기본 접힘:', await p.$eval('#verify-detail', (e) => e.classList.contains('closed')));
await p.$eval('.detail-toggle', (e) => e.click()); await w(200);
const att = await p.$$('xpath///*[@id="verify-detail"]//*[contains(@class,"attempt")][contains(., "1차")]');
console.log('시도 요소:', att.length);
if (att.length) { await att[0].click(); await w(300);
  console.log('[1차 보기] 라벨:', await txt('.overlay-label'), '| 빨간칸:', (await p.$$('.mcal-d.viol')).length, '| bad칩:', (await p.$$('.sess-chip.bad')).length);
  await shot('attempt1'); await att[0].click(); await w(200); }
// 상세 보기 스크롤
await p.evaluate(() => window.scrollTo(0,0)); // 바 버튼은 열림 상태를 따른다: 이미 열려 있으면 '접기' → 먼저 접고 '보기'로 펼치며 이동하는지 확인
if (await p.$('#verify-detail.open')) await p.$eval('.detail-toggle', (e) => e.click());
await click('검증 상세 보기'); await w(700);
console.log('상세 스크롤 y:', await p.evaluate(() => Math.round(window.scrollY)), '| 바 보임:', await p.$eval('.vbar', e=>{const r=e.getBoundingClientRect();return r.bottom<=innerHeight && r.top>=0;}));
// 날짜 칸 클릭 → DayDialog 계획
await p.evaluate(() => window.scrollTo(0,0));
const day = await p.$('.mcal-d .sess-chip'); const cell = await day.evaluateHandle(e=>e.closest('.mcal-d')); await cell.click(); await w(300);
console.log('[다이얼로그]', (await txt('.day-plan')).slice(0,200));
await shot('dialog'); await p.keyboard.press('Escape'); await w(200);
if (await p.$('.dialog')) await click('닫기', "//div[contains(@class,'dialog')]");
// stale: 과제 하나 시간 수정 → 목록에서
await p.evaluate(()=>{const d=document.querySelector('details.list-details'); if(d) d.open=true;}); await w(200);
const inp = await p.$('details.list-details input[type=number]');
if (inp) { await inp.click({clickCount:3}); await inp.type('9'); await w(500); console.log('[stale] 바:', await txt('.vbar'), '| 라벨:', await txt('.overlay-label')); await shot('stale'); }
// FAILED
await click('데모 과제'); await w(300); await scen('always-fail'); await gen();
console.log('\n[FAILED] 바:', await txt('.vbar')); console.log('라벨:', await txt('.overlay-label'), '| 빨간칸:', (await p.$$('.mcal-d.viol')).length);
console.log('패널:', (await txt('.ai-panel')).slice(0,260));
await shot('failed');
await click('EDF 대안 보기'); await w(300);
console.log('[EDF] 라벨:', await txt('.overlay-label'), '| edf칩:', (await p.$$('.sess-chip.edf')).length, '| 빨간칸:', (await p.$$('.mcal-d.viol')).length, '| 바 버튼:', await txt('.vbar'));
await shot('edf');
// INFEASIBLE
await click('불가능 사례'); await w(300); await scen('default'); await gen();
console.log('\n[INFEASIBLE] 바:', await txt('.vbar'), '\n패널:', (await txt('.ai-panel')).slice(0,200)); await shot('infeasible');
// LLM_ERROR
await click('데모 과제'); await w(300); await scen('llm-error'); await gen();
console.log('\n[LLM_ERROR] 바:', await txt('.vbar')); await shot('llmerror');
console.log('\npageerrors (호출 실패 시나리오의 502 는 의도된 것이라 제외):', errs.filter((e) => !/502/.test(e)));
await b.close();

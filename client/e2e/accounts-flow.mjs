import puppeteer from 'puppeteer-core';
import os from 'node:os'; const BASE = process.env.BASE ?? 'http://localhost:3001'; const OUT = process.env.OUT ?? os.tmpdir();
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 1000 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = async (t, root = '//') => { const els = await p.$$(`xpath/${root}button[contains(., '${t}')]`); if (!els.length) throw new Error('no button ' + t); await els[0].evaluate((e) => e.click()); await w(250); };
const txt = async (sel) => ((await p.$(sel)) ? p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ')) : '(없음)');
const ls = () => p.evaluate(() => ({ guest: localStorage.getItem('studyplan.guest.v1')?.length ?? 0, timer: localStorage.getItem('studyplan.timer.v1')?.length ?? 0 }));
const taskCount = () => p.$$eval('.mcal-d .badge', (e) => e.length);
// 데모 과제는 2026년 11월 날짜. 로그인·가입 뒤 앱의 '오늘'이 실제 날짜로 맞춰지면 캘린더가 그달로 넘어가므로(12월 이후 실행 시) 11월로 되돌린 뒤 누른다
const toMonth = async (title = '2026년 11월') => { for (let i = 0; i < 24; i++) { const t = await p.$eval('.mcal-title', (e) => e.textContent); if (t === title) return; const ym = (x) => { const [y, m] = x.match(/\d+/g).map(Number); return y * 12 + m; }; const later = ym(t) > ym(title); await p.click(`.mcal-head .icon-btn[aria-label='${later ? '이전 달' : '다음 달'}']`); await w(120); } throw new Error('달 이동 실패: ' + title); };
const openDay = async (d) => { await toMonth(); const cells = await p.$$('.mcal-d'); for (const c of cells) { const n = await c.$eval('.mcal-num', (e) => e.textContent); const out = await c.evaluate((e) => e.classList.contains('out')); if (n === d && !out) { await c.evaluate((e) => e.click()); break; } } await w(250); };
const type = async (label, v) => { const [el] = await p.$$(`xpath///label[contains(., '${label}')]//input`); await el.click({ clickCount: 3 }); await el.type(v); };
const shot = (n) => p.screenshot({ path: `${OUT}/accounts-flow-${Date.now()}.png` });
const log = (...a) => console.log(...a);

await p.goto(BASE, { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' }); await w(300);
log('① 첫 접속 머리:', await txt('.acct'));
await btn('데모 과제'); await w(300);
log('  데모 후 배지:', await taskCount());

// 마감일 옮기기
await openDay('26');
log('② 26일 창 마감:', await p.$eval('.dialog .due-row input', (e) => e.value));
const [dt] = await p.$$('.dialog .inline-date input');
await dt.evaluate((e) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, '2026-11-27'); e.dispatchEvent(new Event('input', { bubbles: true })); });
await w(300);
log('  옮김 안내:', await txt('.dialog .notice.ok'));
await btn('그 날짜 열기'); log('  열린 창:', await txt('.dialog-head h3'), '| 이날 마감 수:', (await p.$$('.dialog .due-row')).length);
// 삭제 → 되돌리기
await btn('삭제', "//div[contains(@class,'dialog')]//");
log('③ 삭제 알림:', await txt('.toast'), '| 배지:', await taskCount());
await shot('undo-toast');
await btn('되돌리기'); log('  되돌린 뒤 배지:', await taskCount());
await p.keyboard.press('Escape'); await w(200);

// 계획 → 수정 → 다시 생성
await p.evaluate(() => { document.querySelector('details.adv').open = true; });
const sels = await p.$$('details.adv select'); await sels[sels.length - 1].select('retry-pass');
await btn('AI 학습 계획 생성'); await w(1200);
await openDay('27'); const [del] = await p.$$("xpath///div[contains(@class,'dialog')]//button[contains(., '삭제')]"); await del.evaluate((e) => e.click()); await w(300); await p.keyboard.press('Escape'); await w(200);
log('④ 수정 후 바:', (await txt('.vbar')).slice(0, 70), '| 다시 생성 버튼:', !!(await p.$$("xpath///div[contains(@class,'vbar')]//button[contains(., '다시 생성')]")).length);
log('  계획 칩 중 삭제된 과제 표시:', await p.$$eval('.sess-chip', (e) => e.filter((x) => x.textContent.includes('(삭제된 과제)')).length));
await shot('stale');
await btn('다시 생성', "//div[contains(@class,'vbar')]//"); await w(1500);
log('  다시 생성 후 stale 태그:', (await p.$$('.vtag')).length, '| 바:', (await txt('.vbar')).slice(0, 40));

// 비회원 데이터가 새로고침 뒤에도 남는가 + 타이머 기록 하나 심기
const before = await taskCount();
await p.evaluate(() => { const n = Date.now(); const d = new Date(n); const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  localStorage.setItem('studyplan.timer.v1', JSON.stringify({ running: null, records: [{ id: 'r1', taskTitle: '알고리즘 과제 3', start: n - 7200e3, end: n - 3600e3, date: ds }] })); });
await p.reload({ waitUntil: 'networkidle0' }); await w(400);
log('⑤ 새로고침 뒤 배지:', await taskCount(), '(전:', before, ') | 순공부 카드:', await p.$$eval('.sum-card', (c) => c[1].innerText.split('\n')[1]));

// 회원가입 = 승계
await btn('로그인 · 가입'); await btn('회원가입', "//div[contains(@class,'seg')]//");
log('⑥ 가입 창 안내:', await txt('.dialog.account .notice'));
await type('이메일', 'demo@studyplan.kr'); await type('비밀번호', 'password123'); await type('비밀번호 확인', 'password123');
await shot('signup');
await btn('가입하고 데이터 옮기기'); await w(800);
log('  알림:', await txt('.toast'));
log('  머리:', await txt('.acct'), '| 배지:', await taskCount(), '| 비회원 저장소:', JSON.stringify(await ls()));
await shot('member');

// 회원: 수정 → 자동 저장 → 새로고침해도 유지
await openDay('28'); const [d2] = await p.$$("xpath///div[contains(@class,'dialog')]//button[contains(., '삭제')]"); await d2.evaluate((e) => e.click()); await w(200); await p.keyboard.press('Escape');
await w(100); log('⑦ 저장 표시(직후):', await txt('.save-dot')); await w(1200); log('  저장 표시(1초 뒤):', await txt('.save-dot'));
const mine = await taskCount();
await p.reload({ waitUntil: 'networkidle0' }); await w(600);
log('  새로고침 뒤 머리:', await txt('.acct'), '| 배지:', await taskCount(), '(저장 전', mine, ')');

// 로그아웃 → 빈 비회원
await btn('demo@studyplan.kr'); await btn('로그아웃'); await w(600);
log('⑧ 로그아웃 알림:', await txt('.toast'), '| 머리:', await txt('.acct'), '| 배지:', await taskCount());
// 다시 로그인
await btn('로그인 · 가입'); await type('이메일', 'demo@studyplan.kr'); await type('비밀번호', 'wrongpass1');
await btn('로그인', "//form//footer//"); await w(500); log('⑨ 틀린 비밀번호:', await txt('.dialog.account .notice.bad'));
await type('비밀번호', 'password123'); await btn('로그인', "//form//footer//"); await w(800);
log('  로그인 알림:', await txt('.toast'), '| 배지:', await taskCount());

// 탈퇴
await btn('demo@studyplan.kr'); await btn('회원탈퇴');
log('⑩ 탈퇴 버튼 비활성(확인 전):', await p.$eval('form.account footer .btn.danger', (e) => e.disabled));
await type('비밀번호 다시', 'password123'); await type('탈퇴', '탈퇴');
await shot('delete');
await btn('계정 영구 삭제'); await w(800);
log('  탈퇴 알림:', await txt('.toast'), '| 머리:', await txt('.acct'), '| 배지:', await taskCount());
const relog = await p.evaluate(async () => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@studyplan.kr', password: 'password123' }) })).status);
log('  탈퇴 후 로그인 응답:', relog);
log('\n화면 오류:', errs.filter((e) => !/401|429/.test(e)));
await b.close();

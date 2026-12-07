import puppeteer from 'puppeteer-core';
import os from 'node:os'; const BASE = process.env.BASE ?? 'http://localhost:3001'; const OUT = process.env.OUT ?? os.tmpdir();
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 1000 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = async (t, root = '//') => { const els = await p.$$(`xpath/${root}button[contains(., '${t}')]`); if (!els.length) throw new Error('no ' + t); await els[0].evaluate((e) => e.click()); await w(250); };
const txt = async (s) => ((await p.$(s)) ? p.$eval(s, (e) => e.innerText.replace(/\s+/g, ' ')) : '(없음)');
const type = async (label, v) => { const [el] = await p.$$(`xpath///label[contains(., '${label}')]//input`); await el.click({ clickCount: 3 }); await el.type(v); };
const real = await p.evaluate(() => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()}`; });

// A. 새 비회원: 오늘 = 실제 날짜, 데모 예외 없음
await p.goto(BASE, { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' }); await w(300);
console.log('A 새 비회원 오늘 칩:', await txt('.today-chip'), '(실제', real + ')', '| 빗금(0시간) 칸:', (await p.$$('.mcal-d.zero')).length);

// B. 지난 '오늘'이 저장된 비회원 → 실제 날짜로 + 알림
await p.evaluate(() => localStorage.setItem('studyplan.guest.v1', JSON.stringify({ tasks: [{ id: 't1', title: '옛 과제', type: 'assignment', deadline: '2026-11-20', estimatedHours: 2, importance: 3 }], settings: { today: '2026-11-01', dailyHours: 4, overrides: {} } })));
await p.reload({ waitUntil: 'networkidle0' }); await w(400);
console.log('B 오늘 칩:', await txt('.today-chip'), '| 알림:', await txt('.toast'));

// C. 저장 순서: 첫 저장을 2초 늦춰도 마지막 상태가 서버에 남는가
await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
await btn('데모 과제'); await btn('로그인 · 가입'); await btn('회원가입', "//div[contains(@class,'seg')]//");
await type('이메일', 'order@test.kr'); await type('비밀번호', 'password123'); await type('비밀번호 확인', 'password123');
await btn('가입하고 데이터 옮기기'); await w(800);
await p.setRequestInterception(true);
let nPut = 0; const order = [];
p.on('request', async (r) => {
  if (r.method() === 'PUT' && r.url().endsWith('/api/data')) {
    const k = ++nPut; const n = JSON.parse(r.postData()).data.tasks.length; order.push(`보냄#${k}(일정 ${n})`);
    if (k === 1) await w(2000);                                  // 첫 저장만 2초 지연 (느린 네트워크 흉내)
  }
  r.continue();
});
p.on('response', (res) => { if (res.request().method() === 'PUT' && res.url().endsWith('/api/data')) order.push('응답'); });
const delFirst = async () => { await p.evaluate(() => document.querySelector('details.list-details').open = true); const [x] = await p.$$('table.tasks button.icon'); await x.evaluate((e) => e.click()); };
await delFirst(); await w(800);                                   // 저장 #1 출발(지연 중)
await delFirst(); await w(3500);                                  // 저장 #2 는 #1 뒤에 줄 서야 함
const server = await p.evaluate(async () => (await (await fetch('/api/data')).json()).data.tasks.length);
const screen = await p.$$eval('table.tasks tbody tr', (r) => r.length);
console.log('C 순서:', order.join(' → '), '| 화면 일정', screen, '= 서버 일정', server, '| 표시:', await txt('.save-dot'));

// D. 저장이 날아가는 중에 로그아웃 → "만료" 오알림이 없어야
nPut = 0; await delFirst(); await w(700);                          // 저장 #1 (2초 지연) 출발
await btn('order@test.kr'); await btn('로그아웃'); await w(3200);
console.log('D 로그아웃 알림:', await txt('.toast'), '| 머리:', await txt('.acct'));
p.removeAllListeners('request'); p.removeAllListeners('response'); await p.setRequestInterception(false);

// E. 되돌리기 알림이 계정 전환 뒤 남지 않는가
await btn('로그인 · 가입'); await type('이메일', 'order@test.kr'); await type('비밀번호', 'password123'); await btn('로그인', '//form//footer//'); await w(700);
await p.evaluate(() => document.querySelector('details.list-details').open = true);
const [x] = await p.$$('table.tasks button.icon'); await x.evaluate((e) => e.click()); await w(200);
console.log('E 삭제 직후 알림:', await txt('.toast'));
await btn('order@test.kr'); await btn('로그아웃'); await w(700);
console.log('  로그아웃 뒤 되돌리기 버튼 남음?', (await p.$$("xpath///div[contains(@class,'toast')]//button[contains(., '되돌리기')]")).length > 0, '| 비회원 일정 수:', await p.$$eval('table.tasks tbody tr', (r) => r.length).catch(() => 0));
console.log('\n화면 오류:', errs);
await b.close();

// mock 응답 파일 생성기. 각 시나리오가 의도한 위반을 정확히 갖는지 validator 로 확인한 뒤 저장한다.
// 실행: node scripts/make-mocks.js
import fs from 'node:fs';
import path from 'node:path';
import { validatePlan, validatePriority } from '../src/validator/validate.js';
import { ROOT as PROJECT, dataFile, readJson } from './paths.js';

const MOCKS = path.join(PROJECT, 'server', 'mocks');   // (예전 URL.pathname 은 Windows·한글 폴더에서 깨짐 → paths.js)
const { tasks, settings } = readJson(dataFile('demo-tasks.json'));
const ctx = { tasks, settings };
const save = (rel, text) => { const f = path.join(MOCKS, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const D = (date, ...s) => ({ date, sessions: s.map(([taskId, hours]) => ({ taskId, hours })) });
const clone = (o) => structuredClone(o);

const priority = { rankings: [
  { taskId: 't4', rank: 1, reason: '마감이 11/26으로 가장 가깝고 2시간이면 끝나 먼저 처리한다.' },
  { taskId: 't1', rank: 2, reason: '11/28 마감에 6시간이 필요해 이번 주 안에 끝내야 한다.' },
  { taskId: 't2', rank: 3, reason: '중요도 5이고 10시간이 필요해 미리 나눠서 시작한다.' },
  { taskId: 't3', rank: 4, reason: '12/2 마감, 8시간. t1 이후 집중한다.' },
  { taskId: 't5', rank: 5, reason: '중요도 5지만 마감이 12/8로 가장 늦어 후반에 몰아서 한다.' },
] };
const good = { days: [
  D('2026-11-24', ['t4', 2], ['t1', 2]),
  D('2026-11-25', ['t1', 2], ['t3', 2]),
  D('2026-11-26', ['t1', 2], ['t3', 2]),
  D('2026-11-27', ['t3', 2], ['t2', 2]),
  D('2026-11-28', ['t3', 2], ['t2', 2]),
  D('2026-11-30', ['t2', 2], ['t5', 2]),
  D('2026-12-01', ['t2', 2], ['t5', 2]),
  D('2026-12-02', ['t2', 1], ['t5', 3]),
  D('2026-12-03', ['t2', 1]),
  D('2026-12-04', ['t5', 4]),
  D('2026-12-05', ['t5', 1]),
] };

// 위반 3건: 11/29(가용 0h)에 배정 R3, 12/4(t2 마감일)에 t2 배정 R2, 12/4 합계 5h > 4h R3
const bad3 = clone(good);
bad3.days[4] = D('2026-11-28', ['t2', 2]);
bad3.days.splice(5, 0, D('2026-11-29', ['t3', 2]));
bad3.days[9] = D('2026-12-03', []);  bad3.days[9].sessions = [];
bad3.days[10] = D('2026-12-04', ['t5', 4], ['t2', 1]);
// 위반 1건: 마지막 날(12/5 t5 1h)을 빠뜨림 → t5 합계 1시간 부족 R4
const bad1 = clone(good); bad1.days.pop();
// 위반 2건: 12/3 가용 1시간 초과 + 그로 인한 t2 초과
const bad2 = clone(good); bad2.days[8] = D('2026-12-03', ['t2', 3]);

const check = (name, plan, expectN) => {
  const v = validatePlan(plan, ctx);
  console.log(`${name.padEnd(28)} 위반 ${v.violations.length}건 ${JSON.stringify(v.counts)}`);
  if (v.violations.length !== expectN) throw new Error(`${name}: 기대 ${expectN}건, 실제 ${v.violations.length}건\n${v.violations.map((x) => x.message).join('\n')}`);
};
check('good', good, 0); check('bad3', bad3, 3); check('bad1', bad1, 1); check('bad2', bad2, 2);
if (!validatePriority(priority, ctx).ok) throw new Error('priority 불량');

const J = (o) => JSON.stringify(o, null, 2);
// 기본(시나리오 없음): 한 번에 통과
save('priority.txt', J(priority));
save('plan.txt', J(good));
// retry-pass: 1차는 ```json 코드블록 + 위반 3건 → 2차 통과 (v1 스타일 응답 흉내)
save('retry-pass/plan.1.txt', '다음은 학습 계획입니다.\n```json\n' + J(bad3) + '\n```');
save('retry-pass/plan.2.txt', J(good));
// always-fail: 3·1·2건 → 최소 위반은 2차
save('always-fail/plan.1.txt', J(bad3));
save('always-fail/plan.2.txt', J(bad1));
save('always-fail/plan.3.txt', J(bad2));
// broken-json: 읽을 수 없는 응답만
save('broken-json/plan.txt', '네, 계획을 짜 드리겠습니다! 11/24에는 DB 퀴즈를 공부하고, 11/25에는 알고리즘 과제를...');
// priority-fail: t5 누락 + 없는 과제 t9
const pf = clone(priority); pf.rankings[4] = { taskId: 't9', rank: 5, reason: '...' };
save('priority-fail/priority.txt', J(pf));
// llm-error: 호출 실패 흉내
save('llm-error/priority.txt', '__ERROR__: Gemini HTTP 429: Resource has been exhausted (mock)');
// retry-call-error: 1차는 위반 3건, 재요청(2차) 호출이 실패 → "초기 오답이지만 재요청 중 호출 오류" (실험 집계에서 오답·미수정과 따로 세는지 확인용)
save('retry-call-error/plan.1.txt', J(bad3));
save('retry-call-error/plan.2.txt', '__ERROR__: Gemini HTTP 503: The model is overloaded (mock)');
// parse: v1 스타일 응답. 순서를 demo-tasks.json(t1~t5)과 맞춰서, 파싱 후 바로 계획 mock 과 이어지게 한다
//   (mock 계획은 입력과 상관없이 고정이므로 taskId 가 어긋나면 위반이 쏟아진다 — 2D 에서 실제로 발견)
// HCI 보고서 시간은 원문에 없는데 8로 채움(환각 흉내)
save('parse.txt', '```json\n' + J([
  { title: '알고리즘 과제 3', type: 'assignment', deadline: '2026-11-28', estimatedHours: 6, importance: null },
  { title: '운영체제 기말고사', type: 'exam', deadline: '2026-12-04', estimatedHours: 10, importance: 5 },
  { title: 'HCI 최종 보고서', type: 'project', deadline: '2026-12-02', estimatedHours: 8, importance: null },
  { title: '데이터베이스 퀴즈', type: 'exam', deadline: '2026-11-26', estimatedHours: 2, importance: null },
  { title: '인공지능활용실습 최종 발표', type: 'project', deadline: '2026-12-08', estimatedHours: 12, importance: null },
]) + '\n```');
console.log('mocks 저장 완료');

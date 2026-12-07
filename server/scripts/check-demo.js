// 시연 데이터로 입력 검사 → 사전 검사 → EDF 기준선 계획 → R1~R5 검증 결과를 화면에 출력
// 실행: (server 폴더에서) npm run check:demo
import { validateInput, checkFeasibility, validatePlan } from '../src/validator/validate.js';
import { scheduleEDF } from '../src/scheduler/edf.js';
import { fmtKo } from '../src/utils/date.js';
import { dataFile, readJson } from './paths.js';

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['demo-tasks.json', 'demo-infeasible.json'];

for (const f of files) {
  const { tasks, settings } = readJson(dataFile(f));
  console.log(`\n━━ ${f} ━━`);

  const input = validateInput(tasks, settings);
  console.log(`[입력 검사] ${input.ok ? '통과' : 'INVALID_INPUT'}`);
  input.errors.forEach((e) => console.log(`  - ${e.field}: ${e.message}`));
  if (!input.ok) continue;

  const feas = checkFeasibility(tasks, settings);
  console.log(`[사전 검사] ${feas.ok ? '통과' : 'INFEASIBLE'}`);
  console.log('  마감일        필요   가용   판정');
  for (const c of feas.checkpoints) {
    console.log(`  ${fmtKo(c.deadline).padEnd(10)} ${String(c.required).padStart(5)}h ${String(c.capacity).padStart(5)}h   ${c.ok ? 'OK' : `부족 ${c.shortage}h`}`);
  }
  if (!feas.ok) { console.log(`\n${feas.message}`); continue; }

  const edf = scheduleEDF(tasks, settings);
  console.log(`[EDF 기준선 계획] ${edf.ok ? '생성' : '실패'}`);
  for (const d of edf.plan.days) {
    console.log(`  ${fmtKo(d.date).padEnd(10)} ${d.sessions.map((s) => `${s.taskId} ${s.hours}h`).join(', ')}`);
  }
  const v = validatePlan(edf.plan, { tasks, settings });
  console.log(`[R1~R5 검증] ${v.ok ? '위반 0건' : `위반 ${v.violations.length}건`}`);
}

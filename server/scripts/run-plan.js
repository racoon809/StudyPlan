// 터미널에서 전체 흐름 실행: 사전 검사 → 우선순위 → 계획 → 검증 → 재요청
// 사용 예 (server 폴더에서)
//   npm run plan                                   # mock, v4, demo-tasks.json
//   npm run plan -- --mock retry-pass              # 1차 위반 → 2차 통과
//   npm run plan -- --mock always-fail             # FAILED_MAX_RETRIES
//   npm run plan -- --file demo-infeasible.json    # INFEASIBLE
//   npm run plan -- --mode live --version v1       # 실제 Gemini 호출 (.env 필요)
import './paths.js';   // server/.env 를 어느 폴더에서 실행하든 읽음 (dotenv/config 는 현재 폴더만 봄)
import { parseArgs } from 'node:util';
import { runPlanner } from '../src/planner/loop.js';
import { fmtKo } from '../src/utils/date.js';
import { dataFile, readJson } from './paths.js';

const { values: a } = parseArgs({ options: {
  file: { type: 'string', default: 'demo-tasks.json' },
  version: { type: 'string', default: 'v4' },
  mode: { type: 'string', default: process.env.LLM_MODE ?? 'mock' },
  mock: { type: 'string' },
  'no-validate': { type: 'boolean', default: false },
  json: { type: 'boolean', default: false },
} });

const { tasks, settings } = readJson(dataFile(a.file));   // 'demo-tasks.json' 또는 실제 경로 (Windows '..\\data\\x.json' 도)
const t0 = Date.now();
const r = await runPlanner({ tasks, settings, options: {
  promptVersion: a.version, mode: a.mode, mock: a.mock, validate: !a['no-validate'],
} });
if (a.json) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }

console.log(`\n[${a.file} · ${a.version} · mode=${a.mode}${a.mock ? ` · mock=${a.mock}` : ''}]  requestId=${r.requestId}`);
for (const at of r.attempts) {
  const head = `  ${at.stage.padEnd(8)} ${at.attempt}차  ${at.ok ? '통과' : `위반 ${at.violations.length}건`}`;
  const extra = [at.parsed ? null : '읽기 불가', ...at.warnings].filter(Boolean).join(', ');
  console.log(`${head}${extra ? `  (${extra})` : ''}  ${at.latencyMs}ms  run=${at.runId}`);
  if (!at.ok) at.violations.slice(0, 5).forEach((v) => console.log(`      - [${v.rule}] ${v.message}`));
  if (at.violations.length > 5) console.log(`      … 외 ${at.violations.length - 5}건`);
}

console.log(`\n결과: ${r.status}${r.stage ? ` (단계: ${r.stage})` : ''} · AI 호출 ${r.calls}회 · ${Date.now() - t0}ms`);
if (r.message) console.log(r.message);
if (r.errors) r.errors.forEach((e) => console.log(`  - ${e.field}: ${e.message}`));
if (r.status === 'INFEASIBLE') r.shortages.forEach((s) => console.log(`  ${fmtKo(s.deadline)} 필요 ${s.required}h / 가용 ${s.capacity}h`));
if (r.priority) {
  console.log('\n우선순위');
  [...r.priority.rankings].sort((x, y) => x.rank - y.rank).forEach((p) => console.log(`  ${p.rank}. ${p.taskId}  ${p.reason}`));
}
if (r.plan) {
  console.log(`\n계획${r.status === 'PASSED' ? '' : ` (최소 위반: ${r.bestAttempt}차 시도, 그대로 따르지 말 것)`}`);
  r.plan.days.forEach((d) => console.log(`  ${fmtKo(d.date).padEnd(10)} ${d.sessions.map((s) => `${s.taskId} ${s.hours}h`).join(', ')}`));
}

// v1~v4 정량 실험. 같은 입력을 버전마다 N회 실행하고, 1회 = 1줄(JSONL)로 기록한다.
//
// 설계 요점
//  - 변인 통제: 기본으로 우선순위를 고정(data/fixed-priority.json) → 계획 단계의 차이만 측정
//  - 라운드 로빈: 1회차 v1,v2,v3,v4 → 2회차 v1,v2,... (시간대·서버 상태 차이가 한 버전에 몰리지 않게)
//  - 검증기 on/off: off 를 따로 돌리지 않는다. "1차 시도" = 검증기가 없을 때 사용자가 받았을 계획이므로
//    같은 실행에서 1차 결과(off) vs 최종 결과(on)를 짝지어 비교한다 (호출 한도 절약 + 같은 표본 비교)
//  - 중단해도 안전: 한 줄씩 저장, --resume 으로 이어서 실행
//  - 429(한도 초과): 30s → 60s → 120s 기다렸다 같은 회차 재시도, 그래도 실패면 LLM_ERROR 로 기록
//
// 사용 예 (server 폴더)
//   npm run exp -- --mode mock --runs 2                       # 파이프라인 확인 (결과는 의미 없음)
//   npm run exp -- --mode live --runs 5 --name live-r5        # 실제 실험
//   npm run exp -- --mode live --runs 5 --name live-r5 --resume
//   npm run exp -- --mode live --versions v1,v4 --runs 3 --live-priority   # 우선순위까지 AI가 생성
//
// live 실험 프로토콜 (experiments/README.md 에 전체)
//  - 같은 과제(--file)·같은 모델(GEMINI_MODEL)로 버전마다 5회. --resume 때 모델이 바뀌면 멈춘다 (섞이면 비교 불가)
//  - v3·v4 는 첫 요청이 같다(plan.js 에서 v4.build = v3). 재요청 때 v3 는 같은 프롬프트로 다시 뽑고, v4 만 위반 내용을 알려 준다
//    → summarize 가 "초기 오답 N건 중 재요청으로 M건 수정"을 버전별 건수로 낸다
//  - 호출 오류(LLM_ERROR: 한도·네트워크·빈 응답)는 계획 실패·오답과 따로 기록한다 (callError 칸). 429 로 버리고 다시 한 회차도
//    discarded 칸에 남긴다. 결과가 예상과 달라도 rows.jsonl 을 고치거나 지우지 않는다
//  - 경로: 어느 폴더에서 실행해도, Windows·한글/공백 폴더에서도 같은 파일을 찾는다 (scripts/paths.js)
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, EXP_DIR, dataFile, readJson, rel } from './paths.js';

const { values: a } = parseArgs({ options: {
  versions: { type: 'string', default: 'v1,v2,v3,v4' },
  runs: { type: 'string', default: '5' },
  mode: { type: 'string', default: process.env.LLM_MODE ?? 'mock' },
  file: { type: 'string', default: 'demo-tasks.json' },
  name: { type: 'string' },
  interval: { type: 'string', default: '6500' },   // live 호출 간 최소 간격(ms). 분당 10회 이하
  'live-priority': { type: 'boolean', default: false },
  resume: { type: 'boolean', default: false },
  yes: { type: 'boolean', default: false },
  mock: { type: 'string' },                         // mock 시나리오 (요약·사례 파일 형식 확인용)
} });

const versions = a.versions.split(',').map((s) => s.trim());
const runs = Number(a.runs);
const name = a.name ?? `${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${a.mode}`;
// live 결과만 experiments/ 에 남긴다. mock·replay 는 experiments/_mock/ (git 제외) 으로 분리
//   replay 도 제외하는 이유: 캐시된 같은 답을 재생하므로 독립된 실험 표본이 아님
const isLive = a.mode === 'live';
const outDir = isLive ? path.join(EXP_DIR, name) : path.join(EXP_DIR, '_mock', name);
const rowsFile = path.join(outDir, 'rows.jsonl');
const configFile = path.join(outDir, 'config.json');
const inputFile = dataFile(a.file);
const { tasks, settings } = readJson(inputFile);
const fixedPriority = a['live-priority'] ? null : readJson(dataFile('fixed-priority.json'));
const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
process.env.LLM_MIN_INTERVAL_MS = a.interval;
// mock·replay 호출 기록은 live 증거 파일(logs/runs.jsonl)에 섞지 않는다 → 그 실험 폴더(_mock, git 제외)에
if (!isLive && !process.env.LLM_LOG_FILE) process.env.LLM_LOG_FILE = path.join(outDir, 'runs.jsonl');
// loop.js → llm.js 가 위 환경변수를 읽도록, 설정을 마친 뒤에 불러온다
const { runPlanner } = await import('../src/planner/loop.js');
const { reasonCheck } = await import('../src/metrics/reasonCheck.js');

fs.mkdirSync(outDir, { recursive: true });
const done = new Set(a.resume && fs.existsSync(rowsFile)
  ? fs.readFileSync(rowsFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).key) : []);
if (!a.resume && fs.existsSync(rowsFile) && fs.statSync(rowsFile).size > 0) {
  console.error(`이미 결과가 있습니다: ${rowsFile}\n이어서 하려면 --resume, 새로 하려면 --name 을 바꾸세요.`);
  process.exit(1);
}

// 실행 전 비용 추정
const jobs = [];
for (let r = 1; r <= runs; r++) for (const v of versions) jobs.push({ v, r, key: `${v}|on|${r}` });
const todo = jobs.filter((j) => !done.has(j.key));
const perRunMax = 3 + (fixedPriority ? 0 : 2);
const worstCalls = todo.length * perRunMax;
const minMinutes = a.mode === 'live' ? (todo.length * Number(a.interval)) / 60000 : 0;
const worstMinutes = a.mode === 'live' ? (worstCalls * (Number(a.interval) + 3000)) / 60000 : 0;
// 이어서 할 때는 처음 조건을 그대로 둔다 (시작 시각·모델 덮어쓰기 금지). 모델·입력이 다르면 섞이지 않게 멈춘다
const prev = a.resume && fs.existsSync(configFile) ? readJson(configFile) : null;
const fileRel = rel(inputFile);
if (prev && (prev.model !== model || path.basename(prev.file) !== path.basename(fileRel) || prev.mode !== a.mode)) {
  console.error(`이어서 할 수 없습니다: 처음 조건(모델 ${prev.model}, 입력 ${prev.file}, 모드 ${prev.mode})과 지금(모델 ${model}, 입력 ${fileRel}, 모드 ${a.mode})이 다릅니다.\n` +
    '같은 모델·같은 과제로 5회씩 비교해야 하므로, server/.env 의 GEMINI_MODEL 을 처음 값으로 되돌리거나 --name 을 바꿔 새로 시작하세요.');
  process.exit(1);
}
fs.writeFileSync(configFile, JSON.stringify(prev
  ? { ...prev, resumedAt: [...(prev.resumedAt ?? []), new Date().toISOString()] }
  : { name, mode: a.mode, mock: a.mock ?? null, file: fileRel, versions, runs, interval: Number(a.interval),
      fixedPriority: Boolean(fixedPriority), model, startedAt: new Date().toISOString() }, null, 2));

console.log(`실험 ${name}  mode=${a.mode}  file=${a.file}  우선순위=${fixedPriority ? '고정' : 'AI 생성'}`);
console.log(`버전 ${versions.join(',')} × ${runs}회 = ${jobs.length}건 (남은 ${todo.length}건)`);
console.log(`AI 호출: 최소 ${todo.length}회 ~ 최대 ${worstCalls}회${a.mode === 'live' ? ` · 예상 ${minMinutes.toFixed(0)}~${worstMinutes.toFixed(0)}분` : ''}`);
if (a.mode === 'live' && !a.yes) {
  console.log('무료 한도(분당·일일)를 확인했다면 5초 뒤 시작합니다. 취소: Ctrl+C');
  await sleep(5000);
}

for (const [i, job] of todo.entries()) {
  let res;
  const discarded = [];   // 429 때문에 버리고 다시 한 시도 (투명하게 남김: 언제·몇 번째 시도 뒤에 끊겼는지)
  for (const wait of [0, 30000, 60000, 120000]) {
    if (wait) { console.log(`    429 → ${wait / 1000}초 대기 후 재시도`); await sleep(wait); }
    res = await runPlanner({ tasks, settings, options: { promptVersion: job.v, mode: a.mode, mock: a.mock, fixedPriority } });
    if (!(res.status === 'LLM_ERROR' && /429/.test(res.message))) break;
    discarded.push({ stage: res.stage, afterPlanAttempts: res.attempts.filter((x) => x.stage === 'plan').length, runId: res.runId, message: res.message });
  }
  const row = { ...toRow(job, res), discarded };
  fs.appendFileSync(rowsFile, JSON.stringify(row) + '\n');
  const f = row.first;
  console.log(`[${String(i + 1).padStart(3)}/${todo.length}] ${job.v} #${job.r}  ${res.status.padEnd(18)} ` +
    `1차 ${f ? (f.ok ? '통과' : f.readable ? `위반 ${f.nViolations}` : '읽기불가') : '-'}  ` +
    `시도 ${row.planAttempts}  ${row.latencyTotal}ms  ${f?.warnings?.join(',') ?? ''}` +
    `${row.callError ? `  ※ 호출 오류(${row.callError.stage}, 계획 ${row.callError.afterPlanAttempts}회 뒤): ${row.callError.message.slice(0, 80)}` : ''}`);
}
console.log(`\n저장: ${rel(rowsFile)}${isLive ? '' : `  (mock/replay — 보고서·기록에 쓰지 말 것 · 호출 기록 ${rel(process.env.LLM_LOG_FILE)})`}\n요약: npm run summarize -- ${name}`);

function toRow(job, r) {
  const plans = (r.attempts ?? []).filter((x) => x.stage === 'plan');
  const brief = (x) => x && ({
    ok: x.ok, readable: x.parsed, nViolations: x.violations.length, counts: x.counts, warnings: x.warnings,
    violations: x.violations.slice(0, 12).map((v) => ({ rule: v.rule, message: v.message })), runId: x.runId, latencyMs: x.latencyMs,
  });
  return {
    key: job.key, version: job.v, validate: 'on', run: job.r, ts: new Date().toISOString(),
    file: fileRel, mode: a.mode, model, status: r.status, stage: r.stage ?? null, message: r.status === 'LLM_ERROR' ? r.message : undefined,
    // 호출 오류는 "계획 실패·오답"과 다른 칸: 1차 전에 끊겼는지(afterPlanAttempts 0), 재요청 도중에 끊겼는지(1 이상)
    callError: r.status === 'LLM_ERROR' ? { stage: r.stage, afterPlanAttempts: plans.length, runId: r.runId ?? null, message: r.message } : null,
    requestId: r.requestId, calls: r.calls,
    planAttempts: plans.length,
    passedAt: r.status === 'PASSED' ? r.bestAttempt : null,
    first: brief(plans[0]),
    attempts: plans.map(brief).map(({ violations, ...rest }) => rest),
    latencyTotal: (r.attempts ?? []).reduce((s, x) => s + (x.latencyMs ?? 0), 0),
    finalPlan: r.plan ?? null,
    priority: fixedPriority ? null : r.priority ?? null,
    reasonFlags: !fixedPriority && r.priority ? reasonCheck(r.priority, tasks) : [],
  };
}

function sleep(ms) { return new Promise((res) => setTimeout(res, ms)); }

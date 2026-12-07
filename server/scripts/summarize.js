// 실험 결과(rows.jsonl) → summary.md(보고서·기록용 표) + summary.csv + examples.md(위반·환각 사례, runId 포함)
// 사용: npm run summarize -- <실험 이름>        (experiments/<이름> 또는 experiments/_mock/<이름>)
// 원칙: rows.jsonl 을 고치지 않는다. 호출 오류는 계획 실패·오답과 따로 센다 (src/metrics/experimentStats.js)
import fs from 'node:fs';
import path from 'node:path';
import { planQuality } from '../src/metrics/planQuality.js';
import { scheduleEDF } from '../src/scheduler/edf.js';
import { versionStats, retrySentence, RETRY_STYLE } from '../src/metrics/experimentStats.js';
import { ROOT, EXP_DIR, dataFile, readJson, rel } from './paths.js';

const name = process.argv[2];
if (!name) { console.error('사용: npm run summarize -- <experiments/ 아래 폴더 이름>'); process.exit(1); }
// 'experiments/live-r5', 'experiments\\live-r5' 처럼 경로로 줘도 폴더 이름만 쓴다 (Windows 탭 완성 대비)
const base = path.basename(path.normalize(name).replace(/[\\/]+$/, ''));
const liveDir = path.join(EXP_DIR, base);
const dir = fs.existsSync(liveDir) ? liveDir : path.join(EXP_DIR, '_mock', base);
if (!fs.existsSync(path.join(dir, 'rows.jsonl'))) { console.error(`실험 결과 없음: experiments/${base}/rows.jsonl (또는 experiments/_mock/${base}/rows.jsonl)`); process.exit(1); }
const config = readJson(path.join(dir, 'config.json'));
const rows = fs.readFileSync(path.join(dir, 'rows.jsonl'), 'utf8').trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
const { tasks, settings } = readJson(dataFile(path.join(ROOT, config.file)));
const fixed = readJson(dataFile('fixed-priority.json'));

const RULES = ['R1_SCHEMA', 'R2_AFTER_DEADLINE', 'R3_DAILY_OVER', 'R4_HOURS_MISMATCH', 'R5_OUT_OF_RANGE'];
const pct = (k, n) => (n ? `${Math.round((100 * k) / n)}% (${k}/${n})` : '-');
const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const med = (xs) => { if (!xs.length) return null; const s = [...xs].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const f1 = (x, d = 1) => (x == null ? '-' : x.toFixed(d));

const versions = [...new Set(rows.map((r) => r.version))].sort();
const stats = versions.map((v) => {
  const all = rows.filter((r) => r.version === v);
  const ok = all.filter((r) => r.first);   // 1차 응답을 받은 실행 (재요청 중 호출 오류가 난 실행도 1차 결과는 있으므로 포함)
  const n = ok.length;
  const count = (fn) => ok.filter(fn).length;
  const st = versionStats(all);
  const callLat = ok.flatMap((r) => r.attempts.map((x) => x.latencyMs));
  const passedPlans = ok.filter((r) => r.status === 'PASSED' && r.finalPlan);
  const q = passedPlans.map((r) => planQuality(r.finalPlan, tasks, settings, r.priority ?? fixed));
  const qAvg = (k) => avg(q.map((x) => x[k]).filter((x) => x != null));
  return {
    v, n, errors: all.length - n, st,
    unreadable: count((r) => !r.first.readable),
    fenced: count((r) => r.first.warnings?.includes('FENCED_JSON')),
    extra: count((r) => r.first.warnings?.includes('EXTRA_TEXT')),
    rule: Object.fromEntries(RULES.map((k) => [k, count((r) => (r.first.counts?.[k] ?? 0) > 0)])),
    firstViol: avg(ok.filter((r) => r.first.readable).map((r) => r.first.nViolations)),
    attempts: avg(all.filter((r) => r.status === 'PASSED' || r.status === 'FAILED_MAX_RETRIES').map((r) => r.planAttempts)),   // 호출 오류로 끊긴 실행은 시도 수가 짧으므로 제외
    passedAtAvg: avg(ok.filter((r) => r.passedAt).map((r) => r.passedAt)),
    latCallAvg: avg(callLat), latCallMed: med(callLat),
    latReqAvg: avg(ok.map((r) => r.latencyTotal)),
    reasonFlags: ok.reduce((s, r) => s + (r.reasonFlags?.length ?? 0), 0),
    quality: { n: q.length, examPrep: qAvg('examPrep'), cramming: qAvg('cramming'), spreadDays: qAvg('spreadDays'),
      slackImportant: qAvg('slackImportant'), slackOthers: qAvg('slackOthers'), priorityConsistency: qAvg('priorityConsistency') },
  };
});
const edf = planQuality(scheduleEDF(tasks, settings).plan, tasks, settings, fixed);

let md = `# 실험 요약: ${base}\n\n`;
md += `- 모드: **${config.mode}${config.mock ? ` / ${config.mock}` : ''}**${config.mode === 'mock' ? ' (파이프라인 확인용 — 실험 결과로 쓰지 말 것)' : ''} · 모델: ${config.model} · 입력: ${config.file}\n`;
md += `- 우선순위: ${config.fixedPriority ? '고정 (계획 단계만 비교)' : 'AI 생성'} · 버전별 ${config.runs}회 · 시작 ${config.startedAt}\n`;
md += `- "검증기 끔" = 같은 실행의 1차 시도 결과 (검증기가 없었다면 사용자가 받았을 계획)\n`;
md += `- 호출 오류(한도·네트워크·빈 응답)는 AI 가 틀린 것이 아니므로 통과율 분모에서 빼고 6장에 따로 적었다. 결과는 보정 없이 rows.jsonl 그대로\n`;
const models = [...new Set(rows.map((r) => r.model ?? config.model))];
const short = stats.filter((s) => s.st.runs < config.runs);
if (models.length > 1) md += `- ⚠ **모델이 섞였다**: ${models.join(', ')} → 버전 비교에 쓰지 말 것 (같은 모델로 다시 실행)\n`;
if (short.length) md += `- ⚠ 계획한 ${config.runs}회보다 적게 실행된 버전: ${short.map((s) => `${s.v} ${s.st.runs}회`).join(', ')} (--resume 으로 이어서)\n`;
md += '\n';

md += `## 1. 검증기 효과: 사용자가 받는 계획이 규칙을 지키는 비율\n\n| 버전 | 검증기 끔 (1차 통과) | 검증기 켬 (최종 통과) | 평균 계획 시도 | 통과 시 평균 차수 | 호출 오류 (6장) |\n|---|---|---|---|---|---|\n`;
for (const s of stats) md += `| ${s.v} | ${pct(s.st.firstPass, s.st.firstN)} | ${pct(s.st.finalPass, s.st.finalN)} | ${f1(s.attempts, 2)} | ${f1(s.passedAtAvg, 2)} | ${s.st.callError.total} |\n`;
md += `\n분모: 1차 = 1차 응답을 받은 실행, 최종 = 호출 오류 없이 끝난 실행. 표본이 작으므로 비율 옆 건수를 함께 쓴다.\n`;

md += `\n## 1-1. 재요청 효과: 초기 오답 N건 중 재요청으로 M건 수정\n\n`;
md += `v3·v4 는 첫 요청이 같고, 재요청 때 **v4 만** 어디가 틀렸는지(위반 문장)를 알려 준다. 두 줄의 차이 = 피드백의 효과.\n\n`;
md += `| 버전 | 재요청 방식 | 초기 오답 N | 그중 읽기 불가 | 재요청으로 수정 M | (2차 / 3차) | 한도까지 미수정 K | 재요청 중 호출 오류 E |\n|---|---|---|---|---|---|---|---|\n`;
for (const s of stats) { const r = s.st.retry; md += `| ${s.v} | ${RETRY_STYLE[s.v] ?? '?'} | ${r.initialWrong} | ${r.unreadableFirst} | **${r.fixed}** | ${r.fixedAt2} / ${r.fixedAt3} | ${r.notFixed} | ${r.interrupted} |\n`; }
md += `\n${stats.map((s) => `- ${retrySentence(s.v, s.st)}`).join('\n')}\n`;

md += `\n## 2. 1차 시도 위반 유형 (해당 위반이 1건 이상 나온 실행 비율)\n\n| 버전 | 읽기 불가 | FENCED_JSON | EXTRA_TEXT | R1 형식 | R2 마감 이후 | R3 하루 초과 | R4 합계 | R5 범위 | 평균 위반 수 |\n|---|---|---|---|---|---|---|---|---|---|\n`;
for (const s of stats) md += `| ${s.v} | ${pct(s.unreadable, s.n)} | ${pct(s.fenced, s.n)} | ${pct(s.extra, s.n)} | ${RULES.map((k) => pct(s.rule[k], s.n)).join(' | ')} | ${f1(s.firstViol)} |\n`;

md += `\n## 3. 응답 시간\n\n| 버전 | 호출 1회 평균 | 호출 1회 중앙값 | 요청 1건 평균 (재요청 포함) |\n|---|---|---|---|\n`;
for (const s of stats) md += `| ${s.v} | ${f1(s.latCallAvg / 1000)}초 | ${f1(s.latCallMed / 1000)}초 | ${f1(s.latReqAvg / 1000)}초 |\n`;

md += `\n## 4. 계획 품질: AI(검증 통과 계획 평균) vs EDF 기준선\n\n`;
md += `| 계획 | 표본 | 규칙 위반 | 시험 직전 2일 복습 | 몰아하기 지수 ↓ | 과제당 공부일 수 | 중요 과제 여유일 | 기타 과제 여유일 | 우선순위-완료 순서 일치 |\n|---|---|---|---|---|---|---|---|---|\n`;
md += `| EDF | 1 (결정적) | ${edf.violations} | ${f1(edf.examPrep * 100, 0)}% | ${f1(edf.cramming, 2)} | ${f1(edf.spreadDays)} | ${f1(edf.slackImportant)} | ${f1(edf.slackOthers)} | ${f1(edf.priorityConsistency, 2)} |\n`;
for (const s of stats) {
  const q = s.quality;
  md += `| AI ${s.v} | ${q.n} | 0 | ${q.examPrep == null ? '-' : `${f1(q.examPrep * 100, 0)}%`} | ${f1(q.cramming, 2)} | ${f1(q.spreadDays)} | ${f1(q.slackImportant)} | ${f1(q.slackOthers)} | ${f1(q.priorityConsistency, 2)} |\n`;
}
md += `\n지표 정의는 server/src/metrics/planQuality.js 참고. 프로젝트가 정한 비교 관점이며 "좋은 계획"의 정답이 아님.\n`;
md += `\n| 비교 항목 | EDF | AI |\n|---|---|---|\n| 규칙 준수 | 항상 (사전 검사 통과 시 보장) | 보장 없음 → 검증기·재요청 필요 |\n| 자연어 입력 | 불가 | 가능 (기능 ①) |\n| 우선순위 근거 | 없음 | 있음 (단, 사실 대조 필요) |\n| 비용·지연 | 0원 · 즉시 | 호출 비용 · 위 3장 응답 시간 |\n| 결정성 | 같은 입력 → 같은 결과 | 실행마다 다름 |\n`;
if (stats.some((s) => s.reasonFlags)) {
  md += `\n## 5. 우선순위 근거 사실 대조 (AI 생성 우선순위일 때)\n\n| 버전 | 확인 필요 표시 수 |\n|---|---|\n`;
  for (const s of stats) md += `| ${s.v} | ${s.reasonFlags} |\n`;
}
md += `\n## 6. 호출 오류 (계획 실패·오답과 별도)\n\n`;
const errRows = rows.filter((r) => r.status === 'LLM_ERROR' || r.discarded?.length);
if (!errRows.length) md += '- 없음\n';
else {
  md += `| 버전 | 회차 | 결과 | 끊긴 단계 | 계획 시도 몇 회 뒤 | 429 로 버리고 다시 한 시도 | 메시지 (앞부분) |\n|---|---|---|---|---|---|---|\n`;
  for (const r of errRows) {
    const ce = r.callError ?? (r.status === 'LLM_ERROR' ? { stage: r.stage, afterPlanAttempts: r.planAttempts, message: r.message } : null);
    md += `| ${r.version} | ${r.run} | ${r.status} | ${ce?.stage ?? '-'} | ${ce ? ce.afterPlanAttempts : '-'} | ${r.discarded?.length ?? 0} | ${(ce?.message ?? r.discarded?.at(-1)?.message ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 90)} |\n`;
  }
}
fs.writeFileSync(path.join(dir, 'summary.md'), md);

const csvHead = ['version', 'runs', 'firstN', 'firstPass', 'finalN', 'finalPass', 'initialWrong', 'retryFixed', 'retryNotFixed', 'retryInterrupted', 'callErrors', 'callErrorsBeforeFirst', 'discarded429', 'unreadable', 'fenced', 'extra', ...RULES, 'firstViolAvg', 'attemptsAvg', 'latCallAvgMs', 'latReqAvgMs'];
const csv = [csvHead.join(',')].concat(stats.map((s) => [s.v, s.st.runs, s.st.firstN, s.st.firstPass, s.st.finalN, s.st.finalPass,
  s.st.retry.initialWrong, s.st.retry.fixed, s.st.retry.notFixed, s.st.retry.interrupted, s.st.callError.total, s.st.callError.beforeFirst, s.st.callError.discarded429, s.unreadable, s.fenced, s.extra,
  ...RULES.map((k) => s.rule[k]), f1(s.firstViol, 2), f1(s.attempts, 2), Math.round(s.latCallAvg ?? 0), Math.round(s.latReqAvg ?? 0)].join(',')));
fs.writeFileSync(path.join(dir, 'summary.csv'), csv.join('\n') + '\n');

let ex = `# 위반·환각 사례 (1차 시도, runId 로 logs/runs.jsonl 원문 확인)\n\n`;
for (const v of versions) {
  ex += `## ${v}\n\n`;
  const seen = new Map();
  for (const r of rows.filter((x) => x.version === v && x.first)) {
    if (!r.first.readable) { if (!seen.has('unreadable')) { seen.set('unreadable', 1); ex += `- [읽기 불가] ${r.first.violations[0]?.message} · run \`${r.first.runId}\`\n`; } continue; }
    for (const x of r.first.violations) {
      const c = seen.get(x.rule) ?? 0;
      if (c < 2) { seen.set(x.rule, c + 1); ex += `- [${x.rule}] ${x.message} · run \`${r.first.runId}\`\n`; }
    }
    for (const fl of r.reasonFlags ?? []) ex += `- [근거 대조 ${fl.kind}] ${fl.taskId}: ${fl.detail} — “${fl.reason}”\n`;
  }
  if (!seen.size) ex += '- 1차 위반 없음\n';
  ex += '\n';
}
fs.writeFileSync(path.join(dir, 'examples.md'), ex);

console.log(md);
console.log(`저장: ${rel(dir)}/summary.md, summary.csv, examples.md`);

// 정적 시연판(GitHub Pages · 로컬 HTML) 전용 LLM 창구.
// server/src/services/llm.js 를 빌드할 때 이 파일로 바꿔 끼운다 (vite.site.config.js 의 resolveId).
// - Gemini 를 절대 호출하지 않는다. API 키도 쓰지 않는다.
// - 응답은 두 가지 중 하나다.
//   1) mock 고정 응답: server/mocks/*.txt (데모 과제·샘플 문장, 시연영상과 같은 응답)
//   2) 내장 시뮬레이션: 사용자가 직접 넣은 과제·문장일 때, 규칙에 따라 "AI 역할"을 흉내 내는 응답
//      - 계획 1차: 일부러 규칙 위반을 섞는다 → 검증기(R1~R5)가 실제로 잡아내는지 보여 주기 위함
//      - 계획 2차 이후: EDF 로 만든 위반 없는 계획 → 재요청으로 고쳐지는 흐름을 체험
//      - 우선순위·문장 정리: 입력값만으로 만든 단순 규칙 결과
//   어느 쪽이든 실제 AI 의 판단이 아니며 실험 수치로 쓰지 않는다.
import { scheduleEDF } from '../../server/src/scheduler/edf.js';
import { addDays, compareDate, availableHours, lastStudyDay, fmtKo } from '../../server/src/utils/date.js';

const MOCKS = import.meta.glob('../../server/mocks/**/*.txt', { query: '?raw', import: 'default', eager: true });
const byName = Object.fromEntries(
  Object.entries(MOCKS).map(([file, text]) => [file.replace(/^.*\/server\/mocks\//, '').replace(/\.txt$/, ''), text]),
);

export const SIM = '__sim__';
// mock-api 가 요청마다 입력을 넣어 둔다 (시뮬레이션은 프롬프트가 아니라 이 값으로 응답을 만든다)
let ctx = { tasks: [], settings: null, text: '', today: '' };
export function setSimContext(next) { ctx = { ...ctx, ...next }; }

export class LLMError extends Error {
  constructor(message, runId) {
    super(message);
    this.name = 'LLMError';
    this.runId = runId;
  }
}

const newRunId = () => `${Date.now()}-static-${Math.random().toString(16).slice(2, 8)}`;

export async function callLLM({ purpose, mockName }) {
  const runId = newRunId();
  const started = Date.now();
  const list = [].concat(mockName ?? purpose);
  if (String(list[0]).startsWith(`${SIM}/`)) {
    const [, rest] = String(list[0]).split('/');
    const [stage, attempt] = rest.split('.');
    const text = simulate(stage, Number(attempt || 1));
    return { runId, text, source: 'mock', latencyMs: Date.now() - started };
  }
  for (const name of list) {
    const text = byName[name];
    if (text === undefined) continue;
    if (text.startsWith('__ERROR__:')) throw new LLMError(text.slice(10).trim(), runId);
    return { runId, text, source: 'mock', latencyMs: Date.now() - started };
  }
  throw new LLMError(`정적 시연판에 준비된 mock 응답이 없습니다: ${list.join(', ')}`, runId);
}

// ── 내장 시뮬레이션 ─────────────────────────────────────────
function simulate(stage, attempt) {
  if (stage === 'priority') return JSON.stringify(simPriority(), null, 2);
  if (stage === 'plan') return JSON.stringify(simPlan(attempt), null, 2);
  if (stage === 'parse') return JSON.stringify(simParse(ctx.text, ctx.today), null, 2);
  return '{}';
}

// 우선순위: 마감 빠른 순 → 중요도 높은 순. 근거 문장은 입력값만 사용한다.
function simPriority() {
  const sorted = [...ctx.tasks].sort((a, b) => compareDate(a.deadline, b.deadline) || (b.importance ?? 3) - (a.importance ?? 3) || a.id.localeCompare(b.id));
  return {
    rankings: sorted.map((t, i) => ({
      taskId: t.id,
      rank: i + 1,
      reason: `[시뮬레이션] 마감 ${fmtKo(t.deadline)}, 예상 ${t.estimatedHours}시간, 중요도 ${t.importance ?? '미입력'} 기준으로 정한 순서`,
    })),
  };
}

// 계획: EDF 로 위반 없는 계획을 만든 뒤, 1차 시도에만 일부러 위반을 섞는다.
function simPlan(attempt) {
  const { plan } = scheduleEDF(ctx.tasks, ctx.settings);
  const days = plan.days.map((d) => ({ date: d.date, sessions: d.sessions.map((s) => ({ ...s })) }));
  if (attempt === 1) injectViolations(days);
  return { days: days.filter((d) => d.sessions.length).sort((a, b) => compareDate(a.date, b.date)) };
}

// 세션 하나에서 1시간(없으면 0.5시간)을 떼어 target 날짜로 옮긴다. 과제별 합계(R4)는 그대로 유지된다.
function moveHours(days, taskId, target) {
  for (const d of days) {
    const s = d.sessions.find((x) => x.taskId === taskId && x.hours > 0);
    if (!s || d.date === target) continue;
    const take = s.hours >= 1 ? 1 : s.hours;
    s.hours -= take;
    d.sessions = d.sessions.filter((x) => x.hours > 0);
    let day = days.find((x) => x.date === target);
    if (!day) { day = { date: target, sessions: [] }; days.push(day); }
    const same = day.sessions.find((x) => x.taskId === taskId);
    if (same) same.hours += take; else day.sessions.push({ taskId, hours: take });
    return true;
  }
  return false;
}

function injectViolations(days) {
  const s = ctx.settings;
  const tasks = [...ctx.tasks].sort((a, b) => compareDate(a.deadline, b.deadline));
  // ① R3: 가용 0시간인 날(쉬는 날)이 있으면, 그날 이후가 마감인 과제 1시간을 그날로 옮긴다
  const lastDay = tasks.reduce((m, t) => (compareDate(lastStudyDay(t.deadline), m) > 0 ? lastStudyDay(t.deadline) : m), s.today);
  for (let d = s.today; compareDate(d, lastDay) <= 0; d = addDays(d, 1)) {
    if (availableHours(d, s) !== 0) continue;
    const t = tasks.find((x) => compareDate(x.deadline, d) > 0);
    if (t && moveHours(days, t.id, d)) break;
  }
  // ② R2: 마감이 가장 늦은 과제 1시간을 마감일 당일로 옮긴다
  const late = tasks[tasks.length - 1];
  if (late) moveHours(days, late.id, late.deadline);
}

// 문장 정리: "과제명 … M월 D일(또는 M/D)까지 … N시간" 형태를 문장마다 단순 규칙으로 뽑는다.
// 찾지 못한 값은 비워 두고(null), 화면이 노란 칸으로 확인을 요청한다.
function simParse(text, today) {
  const year = Number(String(today).slice(0, 4)) || new Date().getFullYear();
  const pieces = String(text).split(/\n|[.;]|(?<=다)\s|,\s*(?=[^,]*(?:월\s*\d|\d+\/\d))/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const p of pieces) {
    const m = p.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) || p.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
    if (!m) continue;
    const mm = String(m[1]).padStart(2, '0');
    const dd = String(m[2]).padStart(2, '0');
    let deadline = `${year}-${mm}-${dd}`;
    if (compareDate(deadline, today) < 0) deadline = `${year + 1}-${mm}-${dd}`;
    const h = p.match(/(\d+(?:\.\d+)?)\s*시간/);
    const title = p.slice(0, m.index).replace(/(은|는|이|가|을|를|도)\s*$/, '').replace(/[,·\s]+$/, '').trim() || null;
    const type = /시험|퀴즈|중간|기말/.test(p) ? 'exam' : /프로젝트|발표|보고서/.test(p) ? 'project' : 'assignment';
    out.push({ title, type, deadline, estimatedHours: h ? Number(h[1]) : null, importance: null });
  }
  return out;
}

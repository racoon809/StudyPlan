// 정적 시연판(GitHub Pages · 로컬 HTML) 전용: 서버 API 를 브라우저 안에서 대신 처리한다.
// - 화면(App.jsx)은 로컬 실행과 같은 코드를 그대로 쓴다. 바뀌는 것은 /api/* 요청을 받는 곳뿐이다.
// - 계획 생성·검증·재요청은 서버와 같은 코드(server/src/planner, validator, scheduler)를 브라우저에서 실행한다.
// - AI 응답은 두 가지다. Gemini 는 호출하지 않으며 API 키도 없다.
//   · 데모 과제·샘플 문장 → server/mocks 의 고정 응답 (시연영상과 같은 retry-pass)
//   · 직접 입력한 과제·문장, 재계획 → 내장 시뮬레이션 (llm-browser.js: 1차에 일부러 위반 → 재요청 시 EDF 계획)
// - 계정 기능은 서버가 필요하므로 쓰지 않는다(비회원으로 이 브라우저에만 저장).
import { runPlanner } from '../../server/src/planner/loop.js';
import { parseTasks } from '../../server/src/planner/parseTasks.js';
import { validateInput, checkFeasibility } from '../../server/src/validator/validate.js';
import { SIM, setSimContext } from './llm-browser.js';
import demo from '../../data/demo-tasks.json';
import sampleText from '../../data/demo-input.txt?raw';

const realFetch = window.fetch.bind(window);
const PLAN_HTTP = { PASSED: 200, INFEASIBLE: 200, FAILED_MAX_RETRIES: 200, INVALID_INPUT: 400, LLM_ERROR: 502 };
const PARSE_HTTP = { OK: 200, INVALID_INPUT: 400, PARSE_ERROR: 422, LLM_ERROR: 502 };
const PLAN_ALLOWED = ['promptVersion', 'validate', 'mode', 'mock', 'maxPlanAttempts', 'maxPriorityAttempts', 'allowFence'];
const ACCOUNT_OFF = '정적 시연판에서는 계정 기능을 사용할 수 없습니다. 비회원으로 이 브라우저에만 저장됩니다. (계정 기능은 로컬 실행에서 확인)';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
// 생성 중 화면이 잠깐이라도 보이도록 짧게 기다린다 (실제 호출 시간을 흉내 내는 값이 아님)
const pause = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('취소됨', 'AbortError')); }, { once: true });
});
// 응답 고르기 (실제 AI 호출은 어느 경우에도 없음)
// - 고급 설정에서 "mock: …" 시나리오를 직접 고른 경우 → 그 고정 응답
// - 기본값: 데모 과제 그대로면 시연영상과 같은 retry-pass(1차 위반 → 재요청 → 2차 통과) 고정 응답,
//           직접 넣은 과제(재계획 포함)면 내장 시뮬레이션
const DEFAULT_SCENARIO = 'retry-pass';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function isDemoInput(tasks = [], settings = {}) {
  const pick = (list) => list.map((t) => [t.id, t.deadline, t.estimatedHours]);
  const pickS = (x) => [x.today, x.dailyHours, x.overrides ?? {}];
  return same(pick(tasks), pick(demo.tasks)) && same(pickS(settings), pickS(demo.settings));
}
const planOptions = (o = {}, tasks, settings) => {
  if (o.mode === 'mock') return { ...o, mode: 'mock' };   // 직접 고른 시나리오 (default 는 mock 이름 없음 = 한 번에 통과)
  return { ...o, mode: 'mock', mock: isDemoInput(tasks, settings) ? DEFAULT_SCENARIO : SIM };
};

async function handle(method, path, body, signal) {
  if (path === '/api/health') return json(200, { ok: true, mode: 'mock', model: '정적 시연판 (Gemini 호출 없음)', static: true });
  if (path === '/api/check' && method === 'POST') {
    const { tasks, settings } = body ?? {};
    const input = validateInput(tasks, settings);
    if (!input.ok) return json(200, { status: 'INVALID_INPUT', errors: input.errors });
    const f = checkFeasibility(tasks, settings);
    return json(200, { status: f.ok ? 'FEASIBLE' : 'INFEASIBLE', checkpoints: f.checkpoints, shortages: f.shortages, message: f.message });
  }
  if (path === '/api/plan' && method === 'POST') {
    const { tasks, settings, options = {} } = body ?? {};
    const safe = planOptions(Object.fromEntries(Object.entries(options).filter(([k]) => PLAN_ALLOWED.includes(k))), tasks, settings);
    setSimContext({ tasks, settings });
    await pause(900, signal);
    const out = await runPlanner({ tasks, settings, options: safe });
    return json(PLAN_HTTP[out.status] ?? 500, out);
  }
  if (path === '/api/parse' && method === 'POST') {
    const { text, today, promptVersion = 'v1', options = {} } = body ?? {};
    await pause(600, signal);
    const isSample = String(text ?? '').trim() === sampleText.trim();
    setSimContext({ text, today });
    const mock = options.mode === 'mock' ? options.mock : (isSample ? undefined : SIM);
    const out = await parseTasks({ text, today, promptVersion, mode: 'mock', mock });
    return json(PARSE_HTTP[out.status] ?? 500, out);
  }
  if (path === '/api/auth/me' || path === '/api/data') return json(401, { message: '로그인되어 있지 않습니다' });
  if (path.startsWith('/api/auth/')) return json(503, { message: ACCOUNT_OFF });
  return json(404, { message: `정적 시연판에 없는 API: ${method} ${path}` });
}

window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  const i = url.pathname.indexOf('/api/');
  if (i === -1 || (url.origin !== location.origin && url.protocol !== 'file:')) return realFetch(input, init);
  const path = url.pathname.slice(i);
  const method = (init.method || 'GET').toUpperCase();
  let body = null;
  try { body = init.body ? JSON.parse(init.body) : null; } catch { body = null; }
  if (init.signal?.aborted) throw new DOMException('취소됨', 'AbortError');
  try {
    return await handle(method, path, body, init.signal);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    return json(500, { status: 'NETWORK_ERROR', message: `정적 시연판 처리 오류: ${e.message}` });
  }
};

// 화면 맨 위 안내 띠: 정적 시연판이고 AI 응답은 고정 응답이라는 점을 항상 보이게 한다
function banner() {
  if (document.getElementById('static-demo-banner')) return;
  const bar = document.createElement('div');
  bar.id = 'static-demo-banner';
  bar.setAttribute('role', 'note');
  bar.innerHTML = '<b>정적 시연판 · 실제 AI 호출 없음</b> · 서버와 Gemini API 없이 브라우저에서 동작합니다. 데모 과제는 <b>mock 고정 응답</b>, 직접 입력한 과제·문장과 재계획은 <b>내장 시뮬레이션</b>(1차에 일부러 위반 → 재요청 시 수정)으로 응답하며, 검증기 R1~R5와 재요청은 실제 코드로 실행됩니다. 실험 결과가 아니며, 계정 기능은 사용할 수 없고 데이터는 이 브라우저에만 저장됩니다. '
    + '<a href="https://github.com/racoon809/StudyPlan#readme">보고서(README)</a> · <a href="../docs/media/studyplan-demo-mock.mp4">시연영상</a> · <a href="https://github.com/racoon809/StudyPlan">GitHub</a>';
  document.body.prepend(bar);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();

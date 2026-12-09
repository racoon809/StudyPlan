// [보완 2026-12] 실제 Gemini API 연동 검증 · 재요청 테스트 (제출 전 1회 실행)
//
// 실행 (server 폴더에서)
//   node scripts/verify-gemini.js              ← 기본: 0~2단계 (호출 2~4회)
//   node scripts/verify-gemini.js --plan       ← 3단계 추가: 실제 앱 흐름(우선순위→계획→검증→재요청) 1회 (호출 2~5회)
//   node scripts/verify-gemini.js --negative   ← 4단계 추가: 틀린 키·틀린 모델명이 "재시도 없이 바로" 실패하는지 (호출 2회)
//
// 단계
//   0. 키 점검    : 키가 있는지, .env 가 git 에 올라가지 않는지 (키 값은 앞 3글자만 출력)
//   1. 모델 확인  : 내 키로 쓸 수 있는 모델 목록에 GEMINI_MODEL 이 있는지 (models.list, 생성 호출 아님)
//   2. 응답 검증  : AI에게 날짜·요일을 JSON 으로 묻고, 정답은 코드(date.js)가 계산해 비교
//                   → 형식이 틀리거나 값이 틀리면 "무엇이 틀렸는지" 알려 주며 재요청 (최대 3회)
//   3. (--plan)    실제 runPlanner 를 live 로 1회
//   4. (--negative) 오류 분류 확인
//
// 기록: logs/verify-gemini.jsonl (발표용 증거 logs/runs.jsonl 과 섞지 않음). API 키는 기록되지 않는다.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, DATA_DIR, readJson } from './paths.js';   // paths.js 가 server/.env 를 읽는다

process.env.LLM_LOG_FILE ??= path.join(ROOT, 'logs', 'verify-gemini.jsonl');
const { callLLM } = await import('../src/services/llm.js');
const { addDays, weekdayKo } = await import('../src/utils/date.js');
const { runPlanner } = await import('../src/planner/loop.js');

const args = new Set(process.argv.slice(2));
const MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
const results = [];
const step = (name, ok, note = '') => { results.push({ name, ok }); console.log(`${ok ? '✔' : '✘'} ${name}${note ? `  — ${note}` : ''}`); };

// ── 0. 키 점검 ─────────────────────────────────────────────
console.log('\n[0] API 키 점검');
const key = process.env.GEMINI_API_KEY ?? '';
if (!key) {
  step('GEMINI_API_KEY 있음', false, 'server/.env 에 GEMINI_API_KEY=... 를 넣으세요 (server/.env.example 복사)');
  process.exit(1);
}
// 키 전체를 화면에 출력하지 않는다. 화면 캡처·발표 영상에 찍히면 그대로 유출이다.
step('GEMINI_API_KEY 있음', true, `${key.slice(0, 3)}… (${key.length}자, 형식: ${key.startsWith('AQ.') ? '인증 키 AQ.' : key.startsWith('AIza') ? '표준 키 AIza' : '알 수 없음'})`);
if (/\s/.test(key) || /^["']|["']$/.test(key)) step('키에 공백·따옴표 없음', false, '.env 에서 따옴표와 앞뒤 공백을 지우세요');
try {
  const tracked = execFileSync('git', ['ls-files', 'server/.env', '.env'], { cwd: ROOT, encoding: 'utf8' }).trim();
  step('.env 가 git 에 추적되지 않음', !tracked, tracked ? `추적 중: ${tracked} → git rm --cached 후 키 재발급` : '');
} catch { console.log('  (git 저장소가 아니어서 추적 여부는 건너뜀)'); }

// ── 1. 모델 확인 ───────────────────────────────────────────
console.log(`\n[1] 모델 확인 (GEMINI_MODEL=${MODEL})`);
try {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    headers: { 'x-goog-api-key': key },   // URL 의 ?key= 대신 헤더 → 서버 접속 기록·브라우저 기록에 키가 남지 않음
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    step('모델 목록 조회', false, `HTTP ${res.status} — ${hint(res.status)}`);
  } else {
    const { models = [] } = await res.json();
    const names = models.filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
    const found = names.includes(MODEL);
    step(`${MODEL} 사용 가능`, found, found ? `생성 가능 모델 ${names.length}개` :
      `목록에 없음. 후보: ${names.filter((n) => /flash/.test(n)).slice(0, 6).join(', ')} → server/.env 의 GEMINI_MODEL 을 바꾸세요`);
  }
} catch (e) {
  step('모델 목록 조회', false, `${e.name}: ${e.message} (인터넷·방화벽 확인)`);
}

// ── 2. 응답 검증 + 재요청 ──────────────────────────────────
console.log('\n[2] 응답 검증 + 재요청 (정답은 코드가 계산)');
const today = '2026-12-08';
const answer = { weekday: weekdayKo(today), later: addDays(today, 10), laterWeekday: weekdayKo(addDays(today, 10)) };
const basePrompt =
  `${today}은 무슨 요일인지, 그리고 그날로부터 10일 뒤의 날짜와 그 요일을 알려 줘.\n` +
  'JSON 객체 하나만 출력: {"weekday":"월","later":"YYYY-MM-DD","laterWeekday":"화"} (요일은 한 글자)';

let prev = null;
let passed = false;
for (let attempt = 1; attempt <= 3 && !passed; attempt++) {
  const user = prev ? `${basePrompt}\n\n직전 답변:\n${prev.text.slice(0, 500)}\n틀린 점:\n- ${prev.problems.join('\n- ')}\n고쳐서 다시 출력해.` : basePrompt;
  let r;
  try {
    r = await callLLM({ purpose: 'verify-date', promptVersion: 'verify', user, jsonMode: true, temperature: 0, mode: 'live', meta: { attempt } });
  } catch (e) {
    // 호출 자체 실패: llm.js 가 일시 오류(429·5xx)는 이미 재시도했다. 여기까지 왔으면 고쳐야 하는 오류.
    step(`${attempt}차 호출`, false, `${e.message.slice(0, 160)} → ${hint(statusOf(e.message))}`);
    break;
  }
  const problems = checkDateAnswer(r.text, answer);
  passed = problems.length === 0;
  // 시도별 결과는 정보로만 출력. 1차가 틀려도 재요청으로 고쳐지면 정상 동작이다.
  console.log(`  ${attempt}차: ${passed ? '통과' : '실패'} · ${r.latencyMs}ms · ${passed ? r.text.trim() : problems.join(' / ')}`);
  prev = { text: r.text, problems, attempt };
}
if (prev) step('응답 검증 (최대 3회)', passed, passed ? `${prev.attempt}차에 통과` :
  '3회 모두 실패: 앱이라면 FAILED_MAX_RETRIES. 틀린 값을 사용자에게 "정답처럼" 보여 주면 안 된다');

// ── 3. 실제 앱 흐름 (--plan) ───────────────────────────────
if (args.has('--plan')) {
  console.log('\n[3] 실제 앱 흐름 1회 (demo-tasks.json, live)');
  const { tasks, settings } = readJson(path.join(DATA_DIR, 'demo-tasks.json'));
  const out = await runPlanner({ tasks, settings, options: { mode: 'live' } });
  for (const a of out.attempts) {
    console.log(`  ${a.stage} ${a.attempt}차: ${a.ok ? '통과' : `위반 ${a.violations.length}건 (${Object.keys(a.counts ?? {}).join(', ') || '형식'})`} · ${a.latencyMs}ms`);
  }
  step(`결과 상태 ${out.status}`, ['PASSED', 'FAILED_MAX_RETRIES'].includes(out.status),
    out.status === 'LLM_ERROR' ? out.message.slice(0, 160) : `호출 ${out.calls}회`);
}

// ── 4. 오류 분류 (--negative) ──────────────────────────────
if (args.has('--negative')) {
  console.log('\n[4] 오류 분류: 고쳐야 하는 오류는 재시도하지 않고 바로 실패해야 한다');
  for (const [label, env, expect] of [
    ['틀린 키', { GEMINI_API_KEY: 'invalid-key-for-test' }, /HTTP (400|401|403)/],
    ['틀린 모델명', { GEMINI_MODEL: 'gemini-model-that-does-not-exist' }, /HTTP 404/],
  ]) {
    const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    Object.assign(process.env, env);
    const t0 = Date.now();
    try {
      await callLLM({ purpose: 'verify-negative', promptVersion: 'verify', user: 'ping', mode: 'live' });
      step(label, false, '성공하면 안 되는데 성공함');
    } catch (e) {
      const fast = Date.now() - t0 < 5000;   // 재시도했다면 1초·2초 대기가 들어가 느려진다
      step(label, expect.test(e.message) && fast, `${e.message.slice(0, 70)} · ${Date.now() - t0}ms${fast ? ' (재시도 없음)' : ' (재시도한 듯 — 확인)'}`);
    } finally {
      Object.assign(process.env, saved);
    }
  }
}

// ── 요약 ──────────────────────────────────────────────────
const bad = results.filter((r) => !r.ok).length;
console.log(`\n요약: ${results.length - bad}/${results.length} 통과 · 기록 ${path.relative(ROOT, process.env.LLM_LOG_FILE)}`);
process.exitCode = bad ? 1 : 0;

// AI 답을 믿지 않고 코드로 검사. 반환값 = 틀린 점 목록 (비어 있으면 통과)
function checkDateAnswer(text, expected) {
  let obj;
  try { obj = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); }
  catch { return ['JSON 으로 읽을 수 없음']; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return ['JSON 객체가 아님'];
  const problems = [];
  for (const k of ['weekday', 'later', 'laterWeekday']) {
    if (typeof obj[k] !== 'string') problems.push(`${k} 없음`);
    else if (obj[k].replace(/요일$/, '') !== expected[k]) problems.push(`${k}: "${obj[k]}" (정답 ${expected[k]})`);
  }
  return problems;
}

function statusOf(msg) { return Number(/HTTP (\d{3})/.exec(msg)?.[1]) || 0; }
function hint(status) {
  return {
    400: '요청 형식 또는 키 형식 오류 — 키를 다시 복사했는지 확인',
    401: '키 인증 실패 — AI Studio 에서 키 상태 확인, 새로 발급',
    403: '키 권한·제한 문제 — 키의 API 제한에 Gemini API(Generative Language API)가 있는지 확인',
    404: '모델명 오류 — [1] 단계의 후보 중 하나로 GEMINI_MODEL 변경',
    429: '호출 한도 초과 — 1분 뒤 다시, 계속되면 하루 한도 (AI Studio 사용량 확인)',
    500: 'Gemini 서버 오류 — 잠시 뒤 다시', 503: 'Gemini 과부하 — 잠시 뒤 다시',
  }[status] ?? '네트워크·키·모델명 순서로 확인';
}

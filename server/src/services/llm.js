// LLM 호출 단일 창구.
// - 앱 전체에서 Gemini 를 부르는 곳은 이 파일 하나뿐이다.
// - 응답은 "원문 텍스트" 그대로 돌려준다. JSON 파싱은 하지 않는다.
//   (AI 출력은 믿지 않는다 → 파싱·검증은 validator 의 R1 SCHEMA 책임)
// - 성공·실패와 관계없이 모든 호출을 logs/runs.jsonl 에 한 줄씩 남긴다.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
// 테스트는 LLM_LOG_FILE 로 다른 파일에 기록 → 실제 증거 파일(runs.jsonl)을 오염시키지 않음
const logFile = () => process.env.LLM_LOG_FILE ?? path.join(ROOT, 'logs', 'runs.jsonl');
const CACHE_DIR = path.join(ROOT, 'logs', 'cache');
const MOCK_DIR = path.join(ROOT, 'server', 'mocks');
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 30_000;

// 무료 등급 분당 한도 대비: live 호출 사이 최소 간격 (LLM_MIN_INTERVAL_MS, 기본 0)
let lastLiveCall = 0;
async function throttle() {
  const gap = Number(process.env.LLM_MIN_INTERVAL_MS ?? 0);
  const wait = lastLiveCall + gap - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastLiveCall = Date.now();
}

export class LLMError extends Error {
  constructor(message, runId) {
    super(message);
    this.name = 'LLMError';
    this.runId = runId;
  }
}

/**
 * @param {object} p
 * @param {string} p.purpose        'parse' | 'priority' | 'plan' | 'weekday-test' ...
 * @param {string} [p.promptVersion]
 * @param {string} [p.system]
 * @param {string} p.user
 * @param {boolean} [p.jsonMode]    true 면 Gemini JSON 모드(responseMimeType). v1 은 일부러 false
 * @param {number} [p.temperature]
 * @param {string} [p.mode]         'mock' | 'live' | 'replay' (기본: 환경변수 LLM_MODE)
 * @param {string|string[]} [p.mockName] mock 파일 이름 후보 (앞에서부터 찾음, 기본: purpose)
 * @param {string} [p.cacheSalt]    replay 캐시 키에 섞을 값 (예: 시도 번호 → 재시도마다 다른 캐시)
 * @param {object} [p.meta]         로그에 함께 남길 값 (예: { attempt: 2 })
 */
export async function callLLM({
  purpose,
  promptVersion = 'v1',
  system = '',
  user,
  jsonMode = false,
  temperature = 0.2,
  mode = process.env.LLM_MODE ?? 'mock',
  mockName,
  cacheSalt = '',
  meta = {},
}) {
  const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
  const runId = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const request = { model, system, user, jsonMode, temperature };
  if (mode === 'live') await throttle(); // 대기 시간은 latencyMs 에 넣지 않는다
  const started = Date.now();

  let result = null;
  let error = null;
  try {
    if (mode === 'mock') result = await fromMock(mockName ?? purpose);
    else if (mode === 'live') result = await callGemini(request);
    else if (mode === 'replay') result = await fromCacheOrLive(request, cacheSalt);
    else throw new Error(`알 수 없는 LLM_MODE: ${mode}`);
  } catch (e) {
    error = e.message;
  }

  await appendLog({
    runId,
    ts: new Date().toISOString(),
    purpose,
    promptVersion,
    mode,
    source: result?.source ?? null, // mock | live | cache
    mockFile: result?.mockFile,
    request,                         // API 키는 request 에 없으므로 로그에 남지 않음
    rawText: result?.text ?? null,
    usage: result?.usage ?? null,
    latencyMs: Date.now() - started,
    error,
    ...meta,
  });

  if (error) throw new LLMError(error, runId);
  return { runId, text: result.text, source: result.source, latencyMs: Date.now() - started };
}

async function callGemini({ model, system, user, jsonMode, temperature }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY 가 없습니다 (server/.env 확인)');

  const body = {
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: {
      temperature,
      ...(jsonMode && { responseMimeType: 'application/json' }),
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    // 429 = 호출 한도 초과, 400 = 요청 형식/모델명 오류, 403 = 키 권한 문제
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`Gemini HTTP ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const cand = data.candidates?.[0];
  const text = cand?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) {
    const reason = cand?.finishReason ?? data.promptFeedback?.blockReason ?? 'unknown';
    throw new Error(`빈 응답 (reason: ${reason})`);
  }
  return { text, usage: data.usageMetadata ?? null, source: 'live' };
}

// 같은 요청(모델+프롬프트+설정)이면 같은 키 → 시연 때 동일 응답 재생
async function fromCacheOrLive(request, salt) {
  // REPLAY_TAG: "테이크" 이름. 테이크마다 따로 저장해 두고, 재생할 테이크를 고른다 (시연 영상용)
  const tag = process.env.REPLAY_TAG ?? '';
  const key = crypto.createHash('sha256').update(JSON.stringify({ request, salt, tag })).digest('hex').slice(0, 16);
  const file = path.join(CACHE_DIR, `${key}.json`);
  try {
    const cached = JSON.parse(await fs.readFile(file, 'utf8'));
    return { ...cached, source: 'cache' };
  } catch {
    const live = await callGemini(request);
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify({ text: live.text, usage: live.usage }, null, 2));
    return live;
  }
}

// mock 응답은 .txt 원문. 일부러 "깨진 JSON" 등을 넣어 검증기 테스트에도 활용 가능
async function fromMock(names) {
  const list = [].concat(names);
  for (const name of list) {
    let text;
    try { text = await fs.readFile(path.join(MOCK_DIR, `${name}.txt`), 'utf8'); } catch { continue; }
    // '__ERROR__:' 로 시작하는 mock = 호출 실패 흉내 (LLM_ERROR 재현용)
    if (text.startsWith('__ERROR__:')) throw new Error(text.slice(10).trim());
    return { text, usage: null, source: 'mock', mockFile: name };
  }
  throw new Error(`mock 파일 없음: ${list.map((n) => `server/mocks/${n}.txt`).join(', ')}`);
}

// 로그 기록 실패가 본 기능을 멈추게 하지 않도록 예외를 삼킨다
async function appendLog(entry) {
  try {
    await fs.mkdir(path.dirname(logFile()), { recursive: true });
    await fs.appendFile(logFile(), JSON.stringify(entry) + '\n', 'utf8');
  } catch (e) {
    console.warn('[llm] 로그 기록 실패:', e.message);
  }
}

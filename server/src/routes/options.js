// [보완 2026-12] 브라우저가 보낸 options 를 서버 기준으로 정리하는 곳.
// 원칙: "돈이 드는 결정(실제 Gemini 호출 여부·횟수)은 서버가 한다."
//   - mode : 클라이언트는 서버 설정(LLM_MODE)보다 "낮은" 모드만 고를 수 있다.  live > replay > mock
//            예) 서버가 mock 인데 브라우저가 live 를 보내면 거절 → 남의 요청으로 내 API 사용량이 나가는 것을 막음
//   - 시도 횟수 : 서버 기본값(우선순위 2회 · 계획 3회)을 넘을 수 없다. 1 미만·소수·문자열은 기본값
//   - mock 이름 : 영문 소문자·숫자·'-' 만 허용 → '../' 같은 경로가 파일 이름에 섞이지 않게
import { DEFAULTS } from '../planner/loop.js';

const RANK = { mock: 0, replay: 1, live: 2 };
const MOCK_NAME = /^[a-z0-9-]{1,40}$/;

export function sanitizeOptions(options = {}, serverMode = process.env.LLM_MODE ?? 'mock') {
  const errors = [];
  const out = {};

  if (options.mode !== undefined) {
    if (!(options.mode in RANK)) errors.push({ field: 'options.mode', message: `알 수 없는 모드: ${options.mode}` });
    else if (RANK[options.mode] > (RANK[serverMode] ?? 0)) {
      errors.push({ field: 'options.mode', message: `서버가 ${serverMode} 모드라 ${options.mode} 요청은 받을 수 없습니다 (server/.env 의 LLM_MODE 확인)` });
    } else out.mode = options.mode;
  }

  if (options.mock !== undefined) {
    if (typeof options.mock !== 'string' || !MOCK_NAME.test(options.mock)) {
      errors.push({ field: 'options.mock', message: 'mock 시나리오 이름은 영문 소문자·숫자·- 만 쓸 수 있습니다' });
    } else out.mock = options.mock;
  }

  const clamp = (v, max) => (Number.isInteger(v) && v >= 1 ? Math.min(v, max) : undefined);
  const pa = clamp(options.maxPlanAttempts, DEFAULTS.maxPlanAttempts);
  const pr = clamp(options.maxPriorityAttempts, DEFAULTS.maxPriorityAttempts);
  if (pa !== undefined) out.maxPlanAttempts = pa;
  if (pr !== undefined) out.maxPriorityAttempts = pr;

  for (const k of ['promptVersion', 'validate', 'allowFence']) if (options[k] !== undefined) out[k] = options[k];
  return { ok: errors.length === 0, options: out, errors };
}

// LLM 연결 테스트 겸 첫 번째 "환각 탐지" 실험.
// 실행: (server 폴더에서) npm run test:llm
//       live 테스트는 LLM_MODE=live npm run test:llm
// AI 답과 date.js 가 계산한 정답을 나란히 출력한다.
import './paths.js';   // server/.env 를 어느 폴더에서 실행하든 읽음 (dotenv/config 는 현재 폴더만 봄)
import { callLLM } from '../src/services/llm.js';
import { addDays, weekdayKo } from '../src/utils/date.js';

const today = '2026-11-24';
const later = addDays(today, 10);

const user =
  `${today}은 무슨 요일인지, 그리고 그날로부터 10일 뒤의 날짜와 그 요일을 알려 줘.\n` +
  `다른 설명 없이 다음 형식으로만 답해: 요일 / YYYY-MM-DD / 요일`;

try {
  const r = await callLLM({ purpose: 'weekday-test', promptVersion: 'probe', user });
  console.log(`[mode=${process.env.LLM_MODE ?? 'mock'} source=${r.source} ${r.latencyMs}ms runId=${r.runId}]`);
  console.log('AI 답      :', r.text.trim());
  console.log('정답(코드) :', `${weekdayKo(today)}요일 / ${later} / ${weekdayKo(later)}요일`);
} catch (e) {
  console.error('호출 실패:', e.message, e.runId ? `(runId=${e.runId})` : '');
  process.exitCode = 1;
}

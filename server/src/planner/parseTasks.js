// 기능 ① 자연어 → Task 배열. AI는 추출만, 확정은 사용자(TaskTable)가 한다.
// AI 출력의 각 칸을 코드가 다시 검사해서, 이상한 값은 버리고(null) 경고로 알린다.
import { callLLM, LLMError } from '../services/llm.js';
import { parsePrompts } from '../prompts/index.js';
import { parsePlanText } from '../validator/validate.js';
import { isHalfHourPos, isPlainObject } from '../validator/rules.js';
import { isValidDate, compareDate } from '../utils/date.js';

const TYPES = ['assignment', 'exam', 'project'];
export const MAX_PARSE_TEXT = 3000;   // [보완] 자연어 입력 상한 (본문 200KB 제한만으로는 프롬프트가 너무 커질 수 있음)

export async function parseTasks({ text, today, promptVersion = 'v1', mode, mock }) {
  if (typeof text !== 'string' || text.trim() === '') return { status: 'INVALID_INPUT', errors: [{ field: 'text', message: '입력 문장이 비어 있습니다' }] };
  if (text.length > MAX_PARSE_TEXT) return { status: 'INVALID_INPUT', errors: [{ field: 'text', message: `입력 문장은 ${MAX_PARSE_TEXT}자 이하로 입력하세요 (현재 ${text.length}자)` }] };
  if (!isValidDate(today)) return { status: 'INVALID_INPUT', errors: [{ field: 'today', message: `today 형식 오류: ${today}` }] };

  const prompt = parsePrompts[promptVersion]?.build({ today, text });
  if (!prompt) return { status: 'INVALID_INPUT', errors: [{ field: 'promptVersion', message: `parse ${promptVersion} 없음` }] };

  let res;
  try {
    res = await callLLM({
      purpose: 'parse', promptVersion, ...prompt, mode,
      mockName: mock ? [`${mock}/parse`, 'parse'] : 'parse',
    });
  } catch (e) {
    if (e instanceof LLMError) return { status: 'LLM_ERROR', stage: 'parse', message: e.message, runId: e.runId };
    throw e;
  }

  // 형식 관용: 코드블록은 벗겨 읽는다 (결정 7-b). 배열 또는 {tasks:[...]} 둘 다 허용
  const parsed = parsePlanText(res.text, { allowFence: true });
  const raw = Array.isArray(parsed.plan) ? parsed.plan : parsed.plan?.tasks;
  if (!Array.isArray(raw)) {
    return { status: 'PARSE_ERROR', message: parsed.violation?.message ?? '과제 배열을 찾지 못함', runId: res.runId, rawText: res.text };
  }

  const warnings = parsed.warnings.map((w) => ({ field: '*', message: `형식 경고: ${w}` }));
  const tasks = raw.filter(isPlainObject).map((item, i) => normalize(item, i, { today, text, warnings }));
  return { status: 'OK', tasks, warnings, runId: res.runId };
}

function normalize(item, i, { today, text, warnings }) {
  const id = `t${i + 1}`;
  const warn = (field, message) => warnings.push({ taskId: id, field, message });

  const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : null;
  if (!title) warn('title', '과제명이 없습니다');

  let type = item.type;
  if (!TYPES.includes(type)) { warn('type', `유형 '${type}'을 알 수 없어 assignment 로 둠`); type = 'assignment'; }

  let deadline = item.deadline;
  if (deadline == null) { warn('deadline', '마감일을 찾지 못했습니다 — 직접 입력 필요'); deadline = null; }
  else if (!isValidDate(deadline)) { warn('deadline', `마감일 형식 오류(${deadline}) — 직접 입력 필요`); deadline = null; }
  else if (compareDate(deadline, today) < 0) warn('deadline', `마감일 ${deadline}이 오늘 이전 — 날짜 변환 오류 가능성`);

  let hours = item.estimatedHours;
  if (hours == null) { warn('estimatedHours', '예상 시간이 없습니다 — 직접 입력 필요'); hours = null; }
  else if (!isHalfHourPos(hours)) { warn('estimatedHours', `예상 시간 이상(${JSON.stringify(hours)}) — 직접 입력 필요`); hours = null; }
  else if (!mentions(text, hours)) {
    // 환각 탐지: 원문에 그 숫자가 없는데 AI가 시간을 채웠다면 지어낸 값일 수 있음
    warn('estimatedHours', `원문에 '${hours}시간'이 없습니다 — AI가 추정한 값일 수 있음, 확인 필요`);
  }

  let importance = item.importance;
  if (importance == null) importance = 3;
  else if (!Number.isInteger(importance) || importance < 1 || importance > 5) {
    warn('importance', `중요도 이상(${JSON.stringify(importance)}) — 3으로 둠`); importance = 3;
  }

  return { id, title, type, deadline, estimatedHours: hours, importance };
}

const mentions = (text, n) => new RegExp(`(^|[^0-9.])${String(n).replace('.', '\\.')}(\\s*시간|\\s*h)`, 'i').test(text);

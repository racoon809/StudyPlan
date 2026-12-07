// 검증 규칙의 "부품"만 모아 둔 파일. AI 호출 없음, 순수 함수만.
// validate.js 가 이 부품들을 조합해 입력 검사 / 사전 검사 / 계획 검증을 한다.
import { isValidDate, fmtKo, compareDate, availableHours } from '../utils/date.js';

export const RULE = {
  SCHEMA: 'R1_SCHEMA',
  AFTER_DEADLINE: 'R2_AFTER_DEADLINE',
  DAILY_OVER: 'R3_DAILY_OVER',
  HOURS_MISMATCH: 'R4_HOURS_MISMATCH',
  OUT_OF_RANGE: 'R5_OUT_OF_RANGE',
};

export const MAX_HOURS_PER_DAY = 24;

// ── 시간 단위 ───────────────────────────────────────────
// 내부 계산은 "0.5시간 = 1단위" 정수로 한다. 비교·합산이 정수 연산이 되어 오차가 없다.
export const toUnits = (h) => Math.round(h * 2);
export const fromUnits = (u) => u / 2;

// 0.5 단위의 0 이상 숫자인지 (가용 시간용: 0 허용)
export function isHalfHourNonNeg(n) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && Number.isInteger(n * 2);
}
// 0.5 단위의 양수인지 (예상 시간·세션 시간용: 0 불허)
export function isHalfHourPos(n) {
  return isHalfHourNonNeg(n) && n > 0;
}

export const hoursText = (h) => `${h}시간`;
export const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ── 위반 객체 생성 ───────────────────────────────────────
export function violation(rule, message, extra = {}) {
  return { rule, message, ...extra };
}

export function taskLabel(task) {
  return task ? `'${task.title}'(${task.id})` : '(알 수 없는 과제)';
}

// ── 규칙별 판정 함수 ─────────────────────────────────────
// 각 함수는 위반이면 violation 객체, 아니면 null 을 돌려준다.

// R2: 세션 날짜 ≥ 마감일 이면 위반 (결정 C-1: 마감 전날까지만)
export function checkAfterDeadline(task, date, hours) {
  if (compareDate(date, task.deadline) < 0) return null;
  return violation(
    RULE.AFTER_DEADLINE,
    `${taskLabel(task)}을 ${fmtKo(date)}에 ${hoursText(hours)} 배정함 — ` +
      `마감 ${fmtKo(task.deadline)} 당일 또는 이후라 배정 불가 (전날까지만 가능)`,
    { taskId: task.id, date }
  );
}

// R3: 그날 배정 합 > 그날 가용 시간
export function checkDailyOver(date, assignedUnits, settings) {
  const cap = availableHours(date, settings);
  if (assignedUnits <= toUnits(cap)) return null;
  const assigned = fromUnits(assignedUnits);
  return violation(
    RULE.DAILY_OVER,
    `${fmtKo(date)} 배정 ${hoursText(assigned)} > 가용 ${hoursText(cap)} ` +
      `(${hoursText(assigned - cap)} 초과)`,
    { date }
  );
}

// R4: 과제별 배정 합 ≠ 예상 시간 (결정 C-2: 정확히 일치)
export function checkHoursMismatch(task, assignedUnits) {
  const need = toUnits(task.estimatedHours);
  if (assignedUnits === need) return null;
  const assigned = fromUnits(assignedUnits);
  const diff = assigned - task.estimatedHours;
  return violation(
    RULE.HOURS_MISMATCH,
    `${taskLabel(task)} 배정 합계 ${hoursText(assigned)} ≠ 예상 ${hoursText(task.estimatedHours)} ` +
      `(${hoursText(Math.abs(diff))} ${diff < 0 ? '부족' : '초과'})`,
    { taskId: task.id }
  );
}

// R5-a: 오늘 이전 날짜
export function checkPastDate(date, today) {
  if (compareDate(date, today) >= 0) return null;
  return violation(
    RULE.OUT_OF_RANGE,
    `${fmtKo(date)}은 오늘(${fmtKo(today)}) 이전 날짜라 배정 불가`,
    { date }
  );
}

// R5-b: 목록에 없는 taskId
export function checkUnknownTask(taskId, taskMap, date) {
  if (taskMap.has(taskId)) return null;
  return violation(
    RULE.OUT_OF_RANGE,
    `${fmtKo(date)}의 '${taskId}'는 과제 목록에 없는 taskId`,
    { taskId, date }
  );
}

export { isValidDate };

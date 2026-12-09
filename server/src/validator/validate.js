// 검증기 진입점. AI 호출 없음.
//   validateInput(tasks, settings)   → INVALID_INPUT 판정 (사용자 입력 검사)
//   checkFeasibility(tasks, settings) → INFEASIBLE 판정 (마감일별 누적 비교)
//   parsePlanText(text, opts)        → LLM 원문 → 객체 (R1 일부)
//   validatePlan(plan, ctx)          → R1~R5 판정
import {
  isValidDate, addDays, compareDate, capacityUntil, fmtKo,
} from '../utils/date.js';
import {
  RULE, MAX_HOURS_PER_DAY, toUnits, fromUnits, isHalfHourNonNeg, isHalfHourPos,
  isPlainObject, violation, hoursText, taskLabel,
  checkAfterDeadline, checkDailyOver, checkHoursMismatch, checkPastDate, checkUnknownTask,
} from './rules.js';

export const MAX_PLAN_TASKS = 50;   // [보완] 계획 1회에 넣을 수 있는 과제 수
export const MAX_TITLE = 100;       // [보완] 계정 저장(doc.js LIMITS.title)과 같은 값

// ════════════════════════════════════════════════════════
// 1. 입력 검사 (INVALID_INPUT)
//    사전 검사·EDF 증명의 "전제 조건"을 여기서 강제한다.
// ════════════════════════════════════════════════════════
export function validateInput(tasks, settings) {
  const errors = [];
  const err = (field, message, taskId) => errors.push({ field, message, ...(taskId && { taskId }) });

  // settings
  if (!isPlainObject(settings)) {
    err('settings', 'settings 객체가 필요합니다');
    return { ok: false, errors };
  }
  if (!isValidDate(settings.today)) err('settings.today', `today 형식 오류: ${settings.today}`);
  if (!isHalfHourNonNeg(settings.dailyHours) || settings.dailyHours > MAX_HOURS_PER_DAY) {
    err('settings.dailyHours', `하루 기본 시간은 0~24 사이 0.5 단위여야 합니다: ${settings.dailyHours}`);
  }
  const overrides = settings.overrides ?? {};
  if (!isPlainObject(overrides)) {
    err('settings.overrides', 'overrides 는 {날짜: 시간} 객체여야 합니다');
  } else {
    for (const [d, h] of Object.entries(overrides)) {
      if (!isValidDate(d)) err('settings.overrides', `예외 날짜 형식 오류: ${d}`);
      if (!isHalfHourNonNeg(h) || h > MAX_HOURS_PER_DAY) {
        err('settings.overrides', `${d}의 가용 시간은 0~24 사이 0.5 단위여야 합니다: ${h}`);
      }
    }
  }

  // tasks
  if (!Array.isArray(tasks) || tasks.length === 0) {
    err('tasks', '과제가 1개 이상 필요합니다');
    return { ok: false, errors };
  }
  // [보완] 상한: 과제 수·제목 길이가 끝없이 크면 프롬프트가 커져 비용·응답 시간이 늘고, 긴 제목에 지시문을 숨길 여지도 커진다
  if (tasks.length > MAX_PLAN_TASKS) {
    err('tasks', `과제는 한 번에 최대 ${MAX_PLAN_TASKS}개까지 계획할 수 있습니다 (현재 ${tasks.length}개)`);
    return { ok: false, errors };
  }
  const seen = new Set();
  tasks.forEach((t, i) => {
    const where = `tasks[${i}]`;
    if (!isPlainObject(t)) return err(where, '과제 항목이 객체가 아닙니다');
    const id = t.id;
    if (typeof id !== 'string' || id.trim() === '') err(`${where}.id`, 'id 가 비어 있습니다');
    else if (seen.has(id)) err(`${where}.id`, `중복된 taskId: ${id}`, id);
    else seen.add(id);

    if (typeof t.title !== 'string' || t.title.trim() === '') err(`${where}.title`, '과제명이 비어 있습니다', id);
    else if (t.title.length > MAX_TITLE) err(`${where}.title`, `과제명은 ${MAX_TITLE}자 이하로 입력하세요`, id);
    if (!isValidDate(t.deadline)) {
      err(`${where}.deadline`, `마감일 형식 오류: ${t.deadline}`, id);
    } else if (isValidDate(settings.today) && compareDate(t.deadline, settings.today) < 0) {
      err(`${where}.deadline`, `마감일 ${fmtKo(t.deadline)}이 이미 지났습니다`, id);
    }
    if (!isHalfHourPos(t.estimatedHours)) {
      err(`${where}.estimatedHours`, `예상 시간은 0보다 큰 0.5 단위 숫자여야 합니다: ${JSON.stringify(t.estimatedHours)}`, id);
    }
    if (!Number.isInteger(t.importance) || t.importance < 1 || t.importance > 5) {
      err(`${where}.importance`, `중요도는 1~5 정수여야 합니다: ${JSON.stringify(t.importance)}`, id);
    }
  });

  return { ok: errors.length === 0, errors };
}

// ════════════════════════════════════════════════════════
// 2. 사전 검사 (INFEASIBLE) — 마감일별 누적 비교
//    전제: validateInput 통과
// ════════════════════════════════════════════════════════
export function checkFeasibility(tasks, settings) {
  const deadlines = [...new Set(tasks.map((t) => t.deadline))].sort(compareDate);

  const checkpoints = deadlines.map((d) => {
    const due = tasks.filter((t) => compareDate(t.deadline, d) <= 0);   // 마감이 d 이하인 과제 전부
    const requiredU = due.reduce((s, t) => s + toUnits(t.estimatedHours), 0);
    const capacityU = toUnits(capacityUntil(addDays(d, -1), settings)); // 오늘 ~ d 전날
    return {
      deadline: d,
      required: fromUnits(requiredU),
      capacity: fromUnits(capacityU),
      shortage: fromUnits(Math.max(0, requiredU - capacityU)),
      taskIds: due.map((t) => t.id),
      ok: requiredU <= capacityU,
    };
  });

  const shortages = checkpoints.filter((c) => !c.ok).map(({ ok, ...rest }) => rest);
  return {
    ok: shortages.length === 0,
    checkpoints,
    shortages,
    message: shortages.length ? infeasibleMessage(shortages[0], tasks, settings) : null,
  };
}

// 사용자 안내 문구. 가장 이른 부족 지점 기준.
function infeasibleMessage(s, tasks, settings) {
  const names = s.taskIds.map((id) => `‘${tasks.find((t) => t.id === id).title}’`).join(', ');
  const lastDay = addDays(s.deadline, -1);
  const period = compareDate(lastDay, settings.today) < 0
    ? `마감 전에 공부할 수 있는 날이 없습니다`
    : `오늘부터 ${fmtKo(lastDay)}까지 공부할 수 있는 시간은 ${hoursText(s.capacity)}입니다`;
  return (
    `계획을 만들 수 없습니다. ${fmtKo(s.deadline)}까지 마감인 ${names}에 ` +
    `총 ${hoursText(s.required)}이 필요하지만, ${period}. (${hoursText(s.shortage)} 부족)\n` +
    `해결 방법: ① 이 기간의 하루 공부 시간을 늘리기 ② 예상 시간을 다시 잡기 ③ 마감 조정이 가능한지 확인하기`
  );
}

// ════════════════════════════════════════════════════════
// 3. LLM 원문 → 객체 (R1 의 "파싱" 부분)
//    allowFence=false(기본): ```json 코드블록으로 감싼 응답도 R1 위반
//    allowFence=true       : 코드블록을 벗겨 읽고 warnings 에 기록 (FENCED_JSON, 밖에 문장이 있으면 EXTRA_TEXT)
// ════════════════════════════════════════════════════════
export function parsePlanText(text, { allowFence = false } = {}) {
  const warnings = [];
  if (typeof text !== 'string') {
    return { plan: null, warnings, violation: violation(RULE.SCHEMA, '응답이 문자열이 아닙니다', { fatal: true }) };
  }
  let body = text.trim();
  // 코드블록이 응답 어디에 있든 찾는다 ("다음은 계획입니다.\n```json ... ```" 같은 응답 포함)
  const fence = body.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence) {
    if (!allowFence) {
      return { plan: null, warnings, violation: violation(RULE.SCHEMA, 'JSON 이 ``` 코드블록으로 감싸져 있음 (순수 JSON 아님)', { fatal: true }) };
    }
    warnings.push('FENCED_JSON');
    if (body.replace(fence[0], '').trim() !== '') warnings.push('EXTRA_TEXT'); // 코드블록 밖 설명 문장
    body = fence[1];
  }
  try {
    return { plan: JSON.parse(body), warnings, violation: null };
  } catch (e) {
    return { plan: null, warnings, violation: violation(RULE.SCHEMA, `JSON 파싱 실패: ${e.message}`, { fatal: true }) };
  }
}

// ════════════════════════════════════════════════════════
// 4. 계획 검증 R1~R5
//    plan: 객체 또는 LLM 원문 문자열
//    fatal:true 위반 = 계획을 읽을 수 없음 (최소 위반 시도 선택 때 후순위)
//    ctx : { tasks, settings }  (validateInput 통과한 값)
// ════════════════════════════════════════════════════════
export function validatePlan(plan, { tasks, settings }, opts = {}) {
  const violations = [];
  const warnings = [];
  const add = (v) => v && violations.push(v);

  // R1-1: 원문이면 파싱부터
  if (typeof plan === 'string') {
    const parsed = parsePlanText(plan, opts);
    warnings.push(...parsed.warnings);
    if (parsed.violation) return result([parsed.violation], warnings);
    plan = parsed.plan;
  }

  // R1-2: 최상위 구조. 여기서 틀리면 더 볼 것이 없으므로 즉시 반환
  if (!isPlainObject(plan) || !Array.isArray(plan.days)) {
    return result([violation(RULE.SCHEMA, '최상위 구조가 {"days": [...]} 형태가 아님', { fatal: true })], warnings);
  }

  const today = settings.today;
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const perDayU = new Map();   // date → 배정 단위 합
  const perTaskU = new Map(tasks.map((t) => [t.id, 0]));
  const seenDates = new Set();

  plan.days.forEach((day, i) => {
    // R1-3: 날짜 항목 구조
    if (!isPlainObject(day)) return add(violation(RULE.SCHEMA, `days[${i}] 가 객체가 아님`));
    const { date, sessions } = day;
    if (!isValidDate(date)) {
      return add(violation(RULE.SCHEMA, `days[${i}].date 가 올바른 YYYY-MM-DD 날짜가 아님: ${JSON.stringify(date)}`));
    }
    if (seenDates.has(date)) {
      return add(violation(RULE.SCHEMA, `${fmtKo(date)} 항목이 중복됨 (날짜당 1개여야 함)`, { date }));
    }
    seenDates.add(date);
    if (!Array.isArray(sessions)) {
      return add(violation(RULE.SCHEMA, `${fmtKo(date)}의 sessions 가 배열이 아님`, { date }));
    }

    // R5-a: 과거 날짜 (세션이 있을 때만 의미 있음)
    if (sessions.length > 0) add(checkPastDate(date, today));

    const seenTasksToday = new Set();
    sessions.forEach((s, j) => {
      // R1-4: 세션 구조
      if (!isPlainObject(s)) return add(violation(RULE.SCHEMA, `${fmtKo(date)} sessions[${j}] 가 객체가 아님`, { date }));
      const { taskId, hours } = s;
      if (typeof taskId !== 'string') {
        return add(violation(RULE.SCHEMA, `${fmtKo(date)} sessions[${j}].taskId 가 문자열이 아님: ${JSON.stringify(taskId)}`, { date }));
      }
      if (!isHalfHourPos(hours)) {
        return add(violation(RULE.SCHEMA,
          `${fmtKo(date)} ${taskId}의 시간이 0보다 큰 0.5 단위 숫자가 아님: ${JSON.stringify(hours)}`, { taskId, date }));
      }
      if (seenTasksToday.has(taskId)) {
        return add(violation(RULE.SCHEMA, `${fmtKo(date)}에 ${taskId} 세션이 중복됨 (과제당 1개로 합쳐야 함)`, { taskId, date }));
      }
      seenTasksToday.add(taskId);

      // R5-b: 없는 taskId → 이후 합산에서 제외
      const unknown = checkUnknownTask(taskId, taskMap, date);
      if (unknown) return add(unknown);

      // R2: 마감 당일 이후
      add(checkAfterDeadline(taskMap.get(taskId), date, hours));

      const u = toUnits(hours);
      perDayU.set(date, (perDayU.get(date) ?? 0) + u);
      perTaskU.set(taskId, perTaskU.get(taskId) + u);
    });
  });

  // R3: 날짜별 합
  [...perDayU.keys()].sort(compareDate).forEach((d) => add(checkDailyOver(d, perDayU.get(d), settings)));
  // R4: 과제별 합 (계획에 아예 없는 과제도 0시간으로 검사됨)
  tasks.forEach((t) => add(checkHoursMismatch(t, perTaskU.get(t.id))));

  return result(violations, warnings);
}

function result(violations, warnings) {
  const counts = {};
  for (const v of violations) counts[v.rule] = (counts[v.rule] ?? 0) + 1;
  return { ok: violations.length === 0, violations, counts, warnings };
}

export { RULE, taskLabel };

// ════════════════════════════════════════════════════════
// 5. 우선순위 검증 (기능 ②). 위반은 R1(형식) / R5(없는 taskId) 로 분류
// ════════════════════════════════════════════════════════
export function validatePriority(priority, { tasks }, opts = {}) {
  const warnings = [];
  if (typeof priority === 'string') {
    const parsed = parsePlanText(priority, opts);
    warnings.push(...parsed.warnings);
    if (parsed.violation) return result([parsed.violation], warnings);
    priority = parsed.plan;
  }
  if (!isPlainObject(priority) || !Array.isArray(priority.rankings)) {
    return result([violation(RULE.SCHEMA, '최상위 구조가 {"rankings": [...]} 형태가 아님', { fatal: true })], warnings);
  }
  const violations = [];
  const ids = new Set(tasks.map((t) => t.id));
  const seenIds = new Set();
  const seenRanks = new Set();
  priority.rankings.forEach((r, i) => {
    if (!isPlainObject(r)) return violations.push(violation(RULE.SCHEMA, `rankings[${i}] 가 객체가 아님`));
    if (typeof r.taskId !== 'string') return violations.push(violation(RULE.SCHEMA, `rankings[${i}].taskId 가 문자열이 아님`));
    if (!ids.has(r.taskId)) return violations.push(violation(RULE.OUT_OF_RANGE, `'${r.taskId}'는 과제 목록에 없는 taskId`, { taskId: r.taskId }));
    if (seenIds.has(r.taskId)) violations.push(violation(RULE.SCHEMA, `${r.taskId}가 두 번 이상 나옴`, { taskId: r.taskId }));
    seenIds.add(r.taskId);
    if (!Number.isInteger(r.rank) || r.rank < 1 || r.rank > tasks.length) {
      violations.push(violation(RULE.SCHEMA, `${r.taskId}의 rank 가 1~${tasks.length} 정수가 아님: ${JSON.stringify(r.rank)}`, { taskId: r.taskId }));
    } else if (seenRanks.has(r.rank)) {
      violations.push(violation(RULE.SCHEMA, `rank ${r.rank}이 중복됨`, { taskId: r.taskId }));
    } else seenRanks.add(r.rank);
    if (typeof r.reason !== 'string' || r.reason.trim() === '') {
      violations.push(violation(RULE.SCHEMA, `${r.taskId}의 근거(reason)가 비어 있음`, { taskId: r.taskId }));
    }
  });
  for (const t of tasks) {
    if (!seenIds.has(t.id)) violations.push(violation(RULE.SCHEMA, `${taskLabel(t)}이 우선순위에서 빠짐`, { taskId: t.id }));
  }
  return result(violations, warnings);
}

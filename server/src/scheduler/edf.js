// EDF(Earliest Deadline First) 기준선 스케줄러. AI 없음.
// 용도
//   1) "사전 검사 통과 ⇒ 해가 존재" 주장을 테스트로 검증하는 도구
//   2) 2E 에서 AI 계획과 비교할 기준선 (FAILED 시 대안 계획 후보)
// 방식: 오늘부터 하루씩, 그날 가용 시간을 "마감이 가장 빠른, 아직 남은 과제"부터 0.5시간 단위로 채운다.
// 이 스케줄러는 중요도·난이도·분산 배치·근거 설명을 전혀 고려하지 않는다 (의도적).
import { addDays, compareDate, availableHours, lastStudyDay } from '../utils/date.js';
import { toUnits, fromUnits } from '../validator/rules.js';

export function scheduleEDF(tasks, settings) {
  // 마감 빠른 순, 같으면 id 순 (결과를 결정적으로 만들기 위한 tie-break)
  const queue = tasks
    .map((t) => ({ id: t.id, deadline: t.deadline, left: toUnits(t.estimatedHours) }))
    .sort((a, b) => compareDate(a.deadline, b.deadline) || a.id.localeCompare(b.id));

  const lastDay = queue.reduce((m, t) => {
    const d = lastStudyDay(t.deadline);
    return compareDate(d, m) > 0 ? d : m;
  }, addDays(settings.today, -1));

  const days = [];
  for (let d = settings.today; compareDate(d, lastDay) <= 0; d = addDays(d, 1)) {
    let cap = toUnits(availableHours(d, settings));
    const sessions = [];
    for (const t of queue) {
      if (cap === 0) break;
      if (t.left === 0 || compareDate(d, t.deadline) >= 0) continue; // 끝났거나 마감 당일 이후
      const take = Math.min(cap, t.left);
      t.left -= take;
      cap -= take;
      sessions.push({ taskId: t.id, hours: fromUnits(take) });
    }
    if (sessions.length) days.push({ date: d, sessions });
  }

  const unscheduled = queue.filter((t) => t.left > 0).map((t) => ({ taskId: t.id, hours: fromUnits(t.left) }));
  return { ok: unscheduled.length === 0, plan: { days }, unscheduled };
}

// 실제 공부 시간을 반영한 재계획 입력 만들기 (3단계). 서버는 바꾸지 않는다.
//
// 핵심 아이디어: 재계획은 "새 기능"이 아니라 입력만 바꾼 같은 요청이다.
//   과제마다  남은 시간 = 원래 예상 시간 − 지금까지 한 시간
//   오늘은    공부 가능 시간 = 오늘 더 할 수 있는 시간
//   → 이 입력으로 기존 /api/plan 을 그대로 부른다 → 사전 검사·우선순위·계획·검증기 R1~R5·재요청 전부 재사용.
//
// 원래 과제의 예상 시간은 고치지 않는다. 매번 "예상 − 누적"으로 새로 계산하므로
// 재계획을 여러 번 눌러도 한 시간을 두 번 빼는 일이 없다.

export const floorHalf = (h) => Math.floor(h * 2 + 1e-9) / 2;   // 한 시간은 내림: 덜 한 것으로 보는 쪽이 안전
export const ceilHalf = (h) => Math.ceil(h * 2 - 1e-9) / 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * @param tasks     현재 과제 목록 (원본, 수정하지 않음)
 * @param settings  현재 설정 { today, dailyHours, overrides }
 * @param done      Map<taskId, 반영할 누적 공부 시간(0.5 단위)>
 * @param todayLeft 오늘 더 공부할 수 있는 시간(0.5 단위)
 * @returns { tasks, settings, finished: [제목], totalLeft }
 */
export function buildReplan(tasks, settings, done, todayLeft) {
  const finished = [];
  const next = [];
  for (const t of tasks) {
    const d = clamp(floorHalf(done.get(t.id) ?? 0), 0, t.estimatedHours);
    const left = t.estimatedHours - d;
    if (left <= 0) finished.push(t.title);          // 다 한 과제는 계획에서 뺀다
    else next.push({ ...t, estimatedHours: left });
  }
  const left = clamp(floorHalf(todayLeft), 0, 24);
  return {
    tasks: next,
    settings: { ...settings, overrides: { ...(settings.overrides ?? {}), [settings.today]: left } },
    finished,
    totalLeft: next.reduce((s, t) => s + t.estimatedHours, 0),
  };
}

// 화면의 기본값: 타이머 누적(제목 기준)은 내림, 오늘 남은 시간 = 오늘 가용 − 오늘 기록(올림)
export function defaults(tasks, byTitle, todayCap, todayStudied) {
  const done = new Map(tasks.map((t) => [t.id, clamp(floorHalf(byTitle.get(t.title.trim()) ?? 0), 0, t.estimatedHours)]));
  return { done, todayLeft: Math.max(0, floorHalf(todayCap - ceilHalf(todayStudied))) };
}

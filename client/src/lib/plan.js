// 계획 + 서버가 준 위반 목록 → 화면에 칠할 위치. 여기서도 판정은 하지 않는다 (위반은 전부 서버 validator 결과).
//   R2(마감 당일 이후)  → 그 날짜의 그 과제 세션
//   R1·R3·R5(날짜 있음) → 그 날짜 칸
//   R4(합계 불일치)     → 그 과제 (날짜 없음)
export function indexPlan(plan, violations = []) {
  const byDate = new Map();
  for (const d of plan?.days ?? []) {
    if (typeof d?.date === 'string') byDate.set(d.date, (d.sessions ?? []).filter((s) => s && typeof s === 'object'));
  }
  const dayViol = new Map();
  const sessViol = new Set();
  const taskViol = new Map();
  for (const v of violations) {
    if (v.rule === 'R2_AFTER_DEADLINE') sessViol.add(`${v.date}.${v.taskId}`);
    if (v.date) dayViol.set(v.date, [...(dayViol.get(v.date) ?? []), v]);
    else if (v.taskId) taskViol.set(v.taskId, [...(taskViol.get(v.taskId) ?? []), v]);
  }
  return { byDate, dayViol, sessViol, taskViol };
}

export const hoursOfDay = (sessions) => sessions.reduce((s, x) => s + (typeof x.hours === 'number' ? x.hours : 0), 0);

// 두 시도 사이에 "어떤 과제가 어느 날짜에서 어느 날짜로 옮겨졌나" (멘토 피드백: '2차 통과' 표기만으로는 무엇이 고쳐졌는지 안 보임)
//   prev·next: { days: [{ date, sessions: [{ taskId, hours }] }] },  prevViolations: 앞 시도에서 서버 validator 가 찾은 위반
//   → [{ taskId, hours, from, to, reasons }]  (from 이나 to 가 null 이면 옮긴 게 아니라 줄이거나 늘린 것)
// 판정은 하지 않는다. 시간 차이를 비교하고, 앞 시도의 위반 중 "옮겨 나온 날짜"에 걸린 것을 이유로 붙일 뿐이다.
// 순서: 위반이 걸린 날짜에서 빠져나온 이동이 먼저 (화면에서 첫 줄 하나만 보여 줘도 핵심이 보이게)
export function planMoves(prev, next, prevViolations = []) {
  const hours = (plan) => {
    const m = new Map();
    for (const d of plan?.days ?? []) for (const s of d?.sessions ?? []) {
      if (typeof d?.date !== 'string' || typeof s?.taskId !== 'string' || typeof s?.hours !== 'number') continue;
      const k = `${s.taskId}|${d.date}`; m.set(k, (m.get(k) ?? 0) + s.hours);
    }
    return m;
  };
  const a = hours(prev); const b = hours(next);
  const byTask = new Map();
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const diff = (b.get(k) ?? 0) - (a.get(k) ?? 0);
    if (Math.abs(diff) < 1e-9) continue;
    const [taskId, date] = k.split('|');
    const t = byTask.get(taskId) ?? { out: [], in: [] };
    (diff < 0 ? t.out : t.in).push({ date, h: Math.abs(diff) });
    byTask.set(taskId, t);
  }
  const reasonsFor = (taskId, date) => prevViolations.filter((v) => v.date === date && (!v.taskId || v.taskId === taskId));
  const moves = [];
  for (const [taskId, t] of byTask) {
    const outs = t.out.sort((x, y) => x.date.localeCompare(y.date));
    const ins = t.in.sort((x, y) => x.date.localeCompare(y.date));
    let i = 0; let j = 0;
    while (i < outs.length && j < ins.length) {       // 빠진 시간과 늘어난 시간을 날짜 순서대로 짝지음
      const h = Math.min(outs[i].h, ins[j].h);
      moves.push({ taskId, hours: h, from: outs[i].date, to: ins[j].date, reasons: reasonsFor(taskId, outs[i].date) });
      outs[i].h -= h; ins[j].h -= h;
      if (outs[i].h < 1e-9) i++;
      if (ins[j].h < 1e-9) j++;
    }
    for (; i < outs.length; i++) moves.push({ taskId, hours: outs[i].h, from: outs[i].date, to: null, reasons: reasonsFor(taskId, outs[i].date) });
    for (; j < ins.length; j++) moves.push({ taskId, hours: ins[j].h, from: null, to: ins[j].date, reasons: [] });
  }
  return moves.sort((x, y) => (y.reasons.length > 0) - (x.reasons.length > 0) || (x.from ?? x.to).localeCompare(y.from ?? y.to));
}

// 우선순위 근거 문장 사실 대조 (환각 의심 탐지). 판정이 아니라 "확인 필요" 표시용.
// 근거에 적힌 날짜·시간·중요도를 그 과제의 실제 값과 비교한다.
//   date        근거의 날짜가 어떤 과제의 마감과도 다름
//   other-date  다른 과제의 마감일을 자기 마감처럼 언급했을 가능성 (다른 과제 언급일 수도 있음 → 약한 신호)
//   hours       근거의 "N시간"이 어떤 과제의 예상 시간과도 다름
//   importance  근거의 "중요도 N"이 자기 중요도와 다름
const md = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };

export function reasonCheck(priority, tasks) {
  const out = [];
  const deadlines = new Set(tasks.map((t) => md(t.deadline)));
  const hoursSet = new Set(tasks.map((t) => t.estimatedHours));
  for (const r of priority?.rankings ?? []) {
    const t = tasks.find((x) => x.id === r.taskId);
    if (!t || typeof r.reason !== 'string') continue;
    const flag = (kind, detail) => out.push({ taskId: t.id, kind, detail, reason: r.reason });
    const dates = [...r.reason.matchAll(/(\d{1,2})\s*\/\s*(\d{1,2})|(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)]
      .map((m) => `${Number(m[1] ?? m[3])}/${Number(m[2] ?? m[4])}`);
    for (const d of dates) {
      if (!deadlines.has(d)) flag('date', `근거의 ${d}는 어떤 과제의 마감일도 아님 (실제 ${md(t.deadline)})`);
      else if (d !== md(t.deadline) && dates.length === 1) flag('other-date', `근거의 ${d}는 다른 과제의 마감일 (이 과제 ${md(t.deadline)})`);
    }
    for (const m of r.reason.matchAll(/(\d+(?:\.\d+)?)\s*시간/g)) {
      const h = Number(m[1]);
      if (!hoursSet.has(h)) flag('hours', `근거의 ${h}시간은 어떤 과제의 예상 시간과도 다름 (실제 ${t.estimatedHours}시간)`);
    }
    for (const m of r.reason.matchAll(/중요도\s*(\d)/g)) {
      if (Number(m[1]) !== t.importance) flag('importance', `근거는 중요도 ${m[1]}, 실제 ${t.importance}`);
    }
  }
  return out;
}

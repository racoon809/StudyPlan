// 계획 "품질" 지표. 규칙 위반(validator)과 별개로, 규칙을 지킨 계획들끼리 비교하기 위한 값.
// 주의: 이 지표들은 이 프로젝트가 정한 기준이다. "좋은 계획"의 정답이 아니라 비교의 관점이다.
//   examPrep        시험 과제: 마감 직전 2일(공부 가능 마지막 날과 그 전날)에 배정된 비율. 높을수록 직전 복습 있음
//   cramming        과제별 (하루 최대 배정 / 예상 시간)의 평균. 높을수록 하루에 몰아서 함
//   spreadDays      과제별 공부하는 날 수의 평균. 높을수록 나눠서 함
//   slackImportant  중요도 4 이상 과제가 마감보다 며칠 먼저 끝나는지 평균. 높을수록 여유
//   slackOthers     중요도 3 이하 과제의 같은 값
//   priorityConsistency  우선순위 순서와 완료 순서가 일치하는 과제 쌍의 비율 (0~1)
import { validatePlan } from '../validator/validate.js';
import { addDays, compareDate, dateRange } from '../utils/date.js';

const daysBetween = (a, b) => dateRange(a, b).length - 1; // a ≤ b
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function planQuality(plan, tasks, settings, priority = null) {
  const v = validatePlan(plan, { tasks, settings });
  const byTask = new Map(tasks.map((t) => [t.id, []])); // taskId → [{date, hours}]
  for (const d of plan.days ?? []) {
    for (const s of d.sessions ?? []) {
      if (byTask.has(s?.taskId) && typeof s.hours === 'number') byTask.get(s.taskId).push({ date: d.date, hours: s.hours });
    }
  }

  const exams = tasks.filter((t) => t.type === 'exam');
  const examPrep = mean(exams.map((t) => {
    const last2 = new Set([addDays(t.deadline, -1), addDays(t.deadline, -2)]);
    return byTask.get(t.id).filter((s) => last2.has(s.date)).reduce((a, s) => a + s.hours, 0) / t.estimatedHours;
  }));

  const cramming = mean(tasks.map((t) => Math.max(0, ...byTask.get(t.id).map((s) => s.hours)) / t.estimatedHours));
  const spreadDays = mean(tasks.map((t) => new Set(byTask.get(t.id).map((s) => s.date)).size));

  const finish = new Map(tasks.map((t) => {
    const ds = byTask.get(t.id).map((s) => s.date).sort(compareDate);
    return [t.id, ds.at(-1) ?? null];
  }));
  const slack = (pred) => mean(tasks.filter(pred).filter((t) => finish.get(t.id) && compareDate(finish.get(t.id), t.deadline) < 0)
    .map((t) => daysBetween(finish.get(t.id), t.deadline)));

  let priorityConsistency = null;
  if (priority?.rankings) {
    const rank = new Map(priority.rankings.map((r) => [r.taskId, r.rank]));
    const ids = tasks.map((t) => t.id).filter((id) => rank.has(id) && finish.get(id));
    let agree = 0; let pairs = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]];
        const byRank = Math.sign(rank.get(a) - rank.get(b));
        const byFinish = Math.sign(compareDate(finish.get(a), finish.get(b)));
        pairs++;
        agree += byFinish === 0 ? 0.5 : byRank === byFinish ? 1 : 0;
      }
    }
    priorityConsistency = pairs ? agree / pairs : null;
  }

  return {
    violations: v.violations.length,
    examPrep,
    cramming,
    spreadDays,
    slackImportant: slack((t) => t.importance >= 4),
    slackOthers: slack((t) => t.importance < 4),
    priorityConsistency,
  };
}

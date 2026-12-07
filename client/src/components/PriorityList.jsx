// ② 우선순위 + 근거. 근거는 AI 판단이므로 "AI 판단"이라고 표시하고, 과제의 실제 값을 옆에 둔다
// (근거 문장이 실제 값과 다르면 사람이 바로 대조할 수 있게).
import { taskColor, TYPE_LABEL } from '../lib/ui.js';
import { fmtW } from '../lib/date.js';

export default function PriorityList({ priority, tasks }) {
  if (!priority) return null;
  const ranked = [...priority.rankings].sort((a, b) => a.rank - b.rank);
  return (
    <section className="card">
      <header className="card-head">
        <h2><span className="step">3</span>우선순위 <span className="ai-tag">AI 판단</span></h2>
        <span className="hint">근거 문장 옆 회색 값은 코드가 가진 실제 값입니다 (대조용)</span>
      </header>
      <ol className="prio">
        {ranked.map((r) => {
          const t = tasks.find((x) => x.id === r.taskId);
          return (
            <li key={r.taskId}>
              <span className="rank" style={{ background: taskColor(tasks, r.taskId) }}>{r.rank}</span>
              <div>
                <div className="prio-title">{t?.title ?? r.taskId} <span className="muted">{r.taskId}</span></div>
                <div className="prio-reason">{r.reason}</div>
                {t && <div className="prio-facts">마감 {fmtW(t.deadline)} · {t.estimatedHours}h · 중요도 {t.importance} · {TYPE_LABEL[t.type]}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

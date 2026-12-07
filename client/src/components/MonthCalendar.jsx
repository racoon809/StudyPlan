// 메인 월간 캘린더
//  1단계: 입력 — 마감 뱃지(유형별 색), 날짜별 공부 가능 시간, 0h 빗금, 파싱 경고(⚠), 날짜 클릭 → onPick
//  2단계: 결과 겹쳐 보기 — overlay = { plan, violations, kind: 'ai'|'attempt'|'edf', label }
//         AI 세션은 초록, EDF 대안은 회색 점선("참고"), 위반은 서버 violations 그대로 빨간색으로 표시
// 판정은 하지 않는다. 위치를 찾아 칠하는 것은 lib/plan.js 의 indexPlan.
import { monthGrid, ymOf, addMonths, hoursOn, weekdayIdx } from '../lib/date.js';
import { TYPE_STYLE, RULE_LABEL } from '../lib/ui.js';
import { indexPlan, hoursOfDay } from '../lib/plan.js';
import { EMPTY_CAL_HINT } from '../lib/guide.js';

const WEEK = ['월', '화', '수', '목', '금', '토', '일'];

export default function MonthCalendar({ month, onMonth, tasks, settings, onPick, warnIds, overlay, views, onView }) {
  const days = monthGrid(month);
  const [y, m] = month.split('-').map(Number);
  const dueOn = new Map();
  tasks.forEach((t) => t.deadline && dueOn.set(t.deadline, [...(dueOn.get(t.deadline) ?? []), t]));
  const title = new Map(tasks.map((t) => [t.id, t.title || t.id]));
  const ix = overlay ? indexPlan(overlay.plan, overlay.violations) : null;
  const empty = tasks.length === 0;   // 일정이 없으면 오늘 칸에 안내 문구 (칸 어디를 눌러도 DayDialog 가 열린다)

  return (
    <section className={`card mcal-card ${tasks.length === 0 ? 'is-empty' : ''} ${overlay?.kind ?? ''} ${overlay?.violations?.length ? 'has-viol' : ''}`}>
      <header className="mcal-head">
        <div className="row gap">
          <div className="mcal-title">{y}년 {m}월</div>
          {views?.length > 1 && (
            <div className="seg" role="tablist" aria-label="캘린더에 표시할 계획">
              {views.map((v) => (
                <button key={v.id} role="tab" aria-selected={v.active} className={`seg-btn ${v.active ? 'on' : ''} ${v.id}`} onClick={() => onView(v.id)}>{v.label}</button>
              ))}
            </div>
          )}
        </div>
        <div className="row gap">
          <button className="btn small" onClick={() => onMonth(ymOf(settings.today))}>오늘</button>
          <button className="icon-btn" onClick={() => onMonth(addMonths(month, -1))} aria-label="이전 달">‹</button>
          <button className="icon-btn" onClick={() => onMonth(addMonths(month, 1))} aria-label="다음 달">›</button>
        </div>
      </header>
      {overlay?.label && <div className={`overlay-label ${overlay.tone ?? ''}`}>{overlay.label}</div>}
      {ix && ix.taskViol.size > 0 && (
        <ul className="task-viol">
          {[...ix.taskViol.values()].flat().map((v, i) => (
            <li key={i}><b>[{RULE_LABEL[v.rule] ?? v.rule}]</b> {v.message} <span className="muted">(특정 날짜가 아닌 과제 전체 문제라 칸에 칠할 수 없음)</span></li>
          ))}
        </ul>
      )}

      <div className="mcal">
        {WEEK.map((w, i) => <div key={w} className={`mcal-w ${i === 6 ? 'sun' : i === 5 ? 'sat' : ''}`}>{w}</div>)}
        {days.map((d) => {
          const out = ymOf(d) !== month;
          const past = d < settings.today;
          const cap = hoursOn(d, settings);
          const due = dueOn.get(d) ?? [];
          const sessions = ix?.byDate.get(d) ?? [];
          const viol = ix?.dayViol.get(d) ?? [];
          const used = hoursOfDay(sessions);
          const cls = ['mcal-d', out && 'out', past && 'past', d === settings.today && 'today',
            !past && cap === 0 && 'zero', weekdayIdx(d) === 0 && 'sun', weekdayIdx(d) === 6 && 'sat', viol.length && 'viol'].filter(Boolean).join(' ');
          return (
            <button key={d} className={cls} onClick={() => onPick(d)} title={viol.length ? viol.map((v) => v.message).join('\n') : '이 날짜에 일정 추가·확인'}>
              <div className="mcal-top">
                <span className="mcal-num">{Number(d.slice(8))}</span>
                {!past && <span className={`mcal-cap ${cap === 0 ? 'none' : ''} ${used > cap ? 'over' : ''}`}>{sessions.length ? `${used}/` : ''}{cap}h</span>}
              </div>
              {empty && d === settings.today && <span className="mcal-hint">{EMPTY_CAL_HINT}</span>}
              {due.map((t) => (
                <span key={t.id} className="badge" style={TYPE_STYLE[t.type] ?? TYPE_STYLE.assignment}>
                  {warnIds.has(t.id) && <b className="warn-dot" title="AI가 채운 값 중 확인이 필요한 칸이 있음">⚠</b>}
                  {t.title || '(제목 없음)'}
                </span>
              ))}
              {sessions.map((s, i) => (
                <span key={i} className={`sess-chip ${overlay.kind} ${ix.sessViol.has(`${d}.${s.taskId}`) ? 'bad' : ''}`}>
                  {title.get(s.taskId) ?? '(삭제된 과제)'} {s.hours}h
                </span>
              ))}
              {viol.length > 0 && <span className="viol-tag">{[...new Set(viol.map((v) => RULE_LABEL[v.rule]))].join(' · ')}</span>}
            </button>
          );
        })}
      </div>

      <div className="legend-row">
        <span><i style={{ background: TYPE_STYLE.assignment.color }} />과제</span>
        <span><i style={{ background: TYPE_STYLE.exam.color }} />시험</span>
        <span><i style={{ background: TYPE_STYLE.project.color }} />발표·프로젝트</span>
        <span><i style={{ background: 'var(--t-plan)' }} />AI 학습 계획</span>
        <span className="muted">· 숫자 h = 배정/공부 가능 시간 · 빗금 = 공부 불가(0h) · 빨간 칸 = 검증기가 찾은 위반 · 날짜를 누르면 상세</span>
      </div>
    </section>
  );
}

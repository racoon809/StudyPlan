// 날짜를 눌렀을 때 뜨는 창: 그날 마감인 일정 확인·수정·삭제, 새 일정 추가, 그날 공부 가능 시간 설정
// 여기서 바꾼 값은 표(TaskTable)와 같은 tasks/settings 상태를 고친다 → /api/check 가 자동으로 다시 검사한다.
import { useEffect, useState } from 'react';
import { fmtLong, hoursOn } from '../lib/date.js';
import { TYPE_LABEL, TYPE_STYLE, RULE_LABEL } from '../lib/ui.js';
import { indexPlan } from '../lib/plan.js';

const EMPTY = { title: '', type: 'assignment', estimatedHours: '', importance: 3 };
const num = (v) => (v === '' || v == null ? null : Number(v));

export default function DayDialog({ date, tasks, settings, onTasks, onSettings, onCellEdit, warnCells, errors, onClose, overlay, onDelete, onJump }) {
  const [draft, setDraft] = useState(EMPTY);
  const [moved, setMoved] = useState(null);   // 마감일을 바꿔 이 날짜에서 사라진 일정 { title, to }
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const due = tasks.map((t, i) => ({ t, i })).filter(({ t }) => t.deadline === date);
  const past = date < settings.today;
  const isOverride = Object.hasOwn(settings.overrides ?? {}, date);
  const cap = hoursOn(date, settings);
  // 2단계: 캘린더에 겹쳐 보고 있는 계획 중 이날 배정과, 검증기가 이날에 대해 남긴 위반 메시지
  const ix = overlay ? indexPlan(overlay.plan, overlay.violations) : null;
  const daySessions = ix?.byDate.get(date) ?? [];
  const dayViol = ix?.dayViol.get(date) ?? [];

  const update = (i, key, value) => {
    onCellEdit(tasks[i].id, key);
    onTasks(tasks.map((t, j) => (j === i ? { ...t, [key]: value } : t)));
  };
  // 삭제는 App 이 맡는다 ("되돌리기" 알림을 띄우려고)
  const remove = (i) => (onDelete ? onDelete(tasks[i].id) : onTasks(tasks.filter((_, j) => j !== i)));
  const moveDeadline = (i, to) => {
    update(i, 'deadline', to);
    if (to && to !== date) setMoved({ title: tasks[i].title || '(제목 없음)', to });
  };
  const add = () => {
    const n = Math.max(0, ...tasks.map((t) => Number(t.id.replace(/\D/g, '')) || 0)) + 1;
    onTasks([...tasks, { id: `t${n}`, title: draft.title.trim(), type: draft.type, deadline: date,
      estimatedHours: num(draft.estimatedHours), importance: Number(draft.importance) }]);
    setDraft(EMPTY);
  };
  const setCap = (h) => onSettings({ ...settings, overrides: { ...settings.overrides, [date]: h } });
  const resetCap = () => { const o = { ...settings.overrides }; delete o[date]; onSettings({ ...settings, overrides: o }); };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label={`${fmtLong(date)} 일정`}>
        <header className="dialog-head">
          <h3>{fmtLong(date)}</h3>
          <button className="icon" onClick={onClose} aria-label="닫기">×</button>
        </header>

        {!past && (
          <div className="cap-row">
            <span>이날 공부 가능 시간</span>
            <input type="number" step="0.5" min="0" max="24" className="narrow" value={cap ?? ''}
              onChange={(e) => setCap(num(e.target.value))} />
            <span>시간</span>
            {isOverride
              ? <button className="btn small" onClick={resetCap}>기본값({settings.dailyHours}h)으로</button>
              : <span className="muted small">기본값</span>}
          </div>
        )}

        {overlay && (daySessions.length > 0 || dayViol.length > 0) && (
          <div className={`day-plan ${overlay.kind}`}>
            <h4>{overlay.kind === 'edf' ? '이날 EDF 대안 배정 (참고 · AI 아님)' : overlay.kind === 'attempt' ? '이날 배정 (선택한 시도)' : '이날 AI 학습 계획'}</h4>
            {daySessions.map((x, k) => (
              <div key={k} className={`sess-row ${ix.sessViol.has(`${date}.${x.taskId}`) ? 'bad' : ''}`}>
                {tasks.find((t) => t.id === x.taskId)?.title ?? '(삭제된 과제)'} <b>{x.hours}시간</b>
              </div>
            ))}
            {dayViol.map((v, k) => <p key={k} className="field-msg">[{RULE_LABEL[v.rule]}] {v.message}</p>)}
          </div>
        )}

        <h4>이날 마감 {due.length > 0 && <span className="muted">({due.length})</span>}</h4>
        {moved && (
          <div className="notice ok small row gap">
            <span>'{moved.title}'의 마감을 <b>{fmtLong(moved.to)}</b>로 옮겼습니다.</span>
            <span className="spacer" />
            {onJump && <button className="btn small" onClick={() => onJump(moved.to)}>그 날짜 열기</button>}
          </div>
        )}
        {due.length === 0 && <p className="muted small">없음</p>}
        {due.map(({ t, i }) => {
          const msg = (k) => errors.get(`${i}.${k}`) ?? warnCells.get(`${t.id}.${k}`);
          const cls = (k) => (errors.has(`${i}.${k}`) ? 'cell-err' : warnCells.has(`${t.id}.${k}`) ? 'cell-warn' : '');
          return (
            <div key={t.id} className="due-row" style={{ borderLeftColor: (TYPE_STYLE[t.type] ?? TYPE_STYLE.assignment).color }}>
              <div className="due-grid">
                <label className={cls('title')}>과제명<input value={t.title ?? ''} onChange={(e) => update(i, 'title', e.target.value)} /></label>
                <label className={cls('type')}>유형
                  <select value={t.type} onChange={(e) => update(i, 'type', e.target.value)}>
                    {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
                <label className={cls('estimatedHours')}>예상 시간
                  <input type="number" step="0.5" min="0.5" value={t.estimatedHours ?? ''} onChange={(e) => update(i, 'estimatedHours', num(e.target.value))} />
                </label>
                <label className={cls('importance')}>중요도
                  <select value={t.importance ?? 3} onChange={(e) => update(i, 'importance', Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </div>
              {['title', 'estimatedHours', 'deadline', 'importance'].map((k) => msg(k) && <p key={k} className="field-msg">{msg(k)}</p>)}
              <div className="row gap due-actions">
                <label className={`inline-date ${cls('deadline')}`}>마감일
                  <input type="date" value={t.deadline ?? ''} min={settings.today} onChange={(e) => moveDeadline(i, e.target.value)} />
                </label>
                <span className="muted small">{t.id}</span>
                <span className="spacer" />
                <button className="btn small danger" onClick={() => remove(i)}>삭제</button>
              </div>
            </div>
          );
        })}

        <h4>새 일정 추가 <span className="muted small">(마감일 = {fmtLong(date)})</span></h4>
        {past ? (
          <p className="muted small">오늘({fmtLong(settings.today)}) 이전 날짜에는 마감을 넣을 수 없습니다.</p>
        ) : (
          <>
            {date === settings.today && <p className="notice amber small">오늘 마감이면 공부할 날이 없어 "계획 불가"로 판정됩니다.</p>}
            <div className="due-grid add">
              <label>과제명<input value={draft.title} placeholder="예) 운영체제 기말고사" onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
              <label>유형
                <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                  {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>예상 시간<input type="number" step="0.5" min="0.5" value={draft.estimatedHours} placeholder="예) 6"
                onChange={(e) => setDraft({ ...draft, estimatedHours: e.target.value })} /></label>
              <label>중요도
                <select value={draft.importance} onChange={(e) => setDraft({ ...draft, importance: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>
            <button className="btn primary" onClick={add} disabled={!draft.title.trim()}>추가</button>
            <span className="muted small"> 값이 맞는지는 추가 후 서버 검사로 바로 표시됩니다</span>
          </>
        )}
      </div>
    </div>
  );
}

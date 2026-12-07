// ① 확인·수정: AI 초안을 사람이 확정하는 곳 + 가용 시간 설정 + 사전 검사 결과(AI 호출 없음)
import { useState } from 'react';
import { TYPE_LABEL, taskColor } from '../lib/ui.js';
import { fmtW } from '../lib/date.js';

const COLS = [
  ['title', '과제명'], ['type', '유형'], ['deadline', '마감일'], ['estimatedHours', '예상(h)'], ['importance', '중요도'],
];

export default function TaskTable({ tasks, settings, onTasks, onSettings, check, cellWarnings, onCellEdit, hidePreCheck, onDelete }) {
  // 셀별 표시: 서버 입력 오류(빨강) > 파싱 경고(노랑)
  const errorAt = new Map();
  (check?.status === 'INVALID_INPUT' ? check.errors : []).forEach((e) => {
    const m = e.field.match(/^tasks\[(\d+)\]\.(\w+)/);
    if (m) errorAt.set(`${m[1]}.${m[2]}`, e.message);
  });
  const cellClass = (i, t, key) =>
    errorAt.has(`${i}.${key}`) ? 'cell-err' : cellWarnings.has(`${t.id}.${key}`) ? 'cell-warn' : '';
  const cellTitle = (i, t, key) => errorAt.get(`${i}.${key}`) ?? cellWarnings.get(`${t.id}.${key}`) ?? '';

  // 사람이 고친 칸은 파싱 경고(노랑)를 지운다 — 확인했다는 뜻
  const update = (i, key, value) => {
    onCellEdit?.(tasks[i].id, key);
    onTasks(tasks.map((t, j) => (j === i ? { ...t, [key]: value } : t)));
  };
  const remove = (i) => (onDelete ? onDelete(tasks[i].id) : onTasks(tasks.filter((_, j) => j !== i)));
  const add = () => {
    const n = Math.max(0, ...tasks.map((t) => Number(t.id.replace(/\D/g, '')) || 0)) + 1;
    onTasks([...tasks, { id: `t${n}`, title: '', type: 'assignment', deadline: null, estimatedHours: null, importance: 3 }]);
  };
  const num = (v) => (v === '' ? null : Number(v));

  const overrides = Object.entries(settings.overrides ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const setOverride = (oldDate, date, hours) => {
    const next = { ...settings.overrides };
    delete next[oldDate];
    if (date) next[date] = hours;
    onSettings({ ...settings, overrides: next });
  };

  return (
    <section className="card">
      <header className="card-head">
        <h2><span className="step">2</span>확인·수정</h2>
        <span className="hint">AI 결과는 초안입니다. 여기서 확정한 값만 계획에 쓰입니다</span>
      </header>

      <table className="tasks">
        <thead>
          <tr><th>ID</th>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}<th /></tr>
        </thead>
        <tbody>
          {tasks.map((t, i) => (
            <tr key={t.id}>
              <td><span className="dot" style={{ background: taskColor(tasks, t.id) }} />{t.id}</td>
              <td className={cellClass(i, t, 'title')} title={cellTitle(i, t, 'title')}>
                <input value={t.title ?? ''} onChange={(e) => update(i, 'title', e.target.value)} />
              </td>
              <td className={cellClass(i, t, 'type')} title={cellTitle(i, t, 'type')}>
                <select value={t.type} onChange={(e) => update(i, 'type', e.target.value)}>
                  {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </td>
              <td className={cellClass(i, t, 'deadline')} title={cellTitle(i, t, 'deadline')}>
                <input type="date" value={t.deadline ?? ''} onChange={(e) => update(i, 'deadline', e.target.value || null)} />
              </td>
              <td className={cellClass(i, t, 'estimatedHours')} title={cellTitle(i, t, 'estimatedHours')}>
                <input type="number" step="0.5" min="0.5" className="narrow" value={t.estimatedHours ?? ''}
                  onChange={(e) => update(i, 'estimatedHours', num(e.target.value))} />
              </td>
              <td className={cellClass(i, t, 'importance')} title={cellTitle(i, t, 'importance')}>
                <select value={t.importance ?? 3} onChange={(e) => update(i, 'importance', Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </td>
              <td><button className="icon" onClick={() => remove(i)} title="삭제">×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn small" onClick={add}>+ 과제 추가</button>

      <div className="settings">
        <label>오늘 <input type="date" value={settings.today} onChange={(e) => onSettings({ ...settings, today: e.target.value })} /></label>
        <label>하루 기본 <input type="number" step="0.5" min="0" max="24" className="narrow" value={settings.dailyHours}
          onChange={(e) => onSettings({ ...settings, dailyHours: num(e.target.value) })} /> 시간</label>
        <div className="overrides">
          <span className="muted">예외 날짜</span>
          {overrides.map(([d, h]) => (
            <span key={d} className="chip">
              <input type="date" value={d} onChange={(e) => setOverride(d, e.target.value, h)} />
              <input type="number" step="0.5" min="0" className="narrow" value={h} onChange={(e) => setOverride(d, d, num(e.target.value))} />h
              <button className="icon" onClick={() => setOverride(d, null)} title="삭제">×</button>
            </span>
          ))}
          <button className="btn small" onClick={() => {
            let d = settings.today; while (settings.overrides?.[d] !== undefined) d = nextDay(d);
            setOverride(null, d, 0);
          }}>+ 예외</button>
        </div>
      </div>

      {!hidePreCheck && <PreCheck check={check} />}
    </section>
  );
}

const nextDay = (d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

// 사전 검사 결과: AI를 부르기 전에 코드가 판정
// compact: 메인 화면용 (멘토 피드백 4, 점진적 공개) — 통과면 한 줄, 불가능이면 부족한 마감만 보여 주고 나머지는 "자세히"
export function PreCheck({ check, compact = false }) {
  const [more, setMore] = useState(false);
  if (!check) return null;
  if (check.status === 'NETWORK_ERROR') return <div className="notice bad">{check.message}</div>;
  if (check.status === 'INVALID_INPUT') {
    return (
      <div className="notice bad">
        <strong>입력 오류 {check.errors.length}건</strong> — 고치기 전에는 계획을 만들지 않습니다 (빨간 칸)
        <ul className="warn-list">{check.errors.slice(0, 6).map((e, i) => <li key={i}>{e.message}</li>)}</ul>
      </div>
    );
  }
  const ok = check.status === 'FEASIBLE';
  const tight = [...check.checkpoints].sort((a, b) => (b.required / Math.max(b.capacity, 0.5)) - (a.required / Math.max(a.capacity, 0.5)))[0];
  const shown = !compact || more ? check.checkpoints : check.checkpoints.filter((c) => !c.ok);
  return (
    <div className={`notice ${ok ? 'ok' : 'amber'} ${compact ? 'compact' : ''}`}>
      <div className="row gap">
        <strong>사전 검사 {ok ? '통과' : '불가능'}</strong>
        <span className="muted">
          {ok ? (tight ? `모든 마감까지 시간이 충분합니다 · 가장 빠듯: ${fmtW(tight.deadline)}까지 ${tight.required}/${tight.capacity}h` : '마감일별 누적 비교')
            : `${check.checkpoints.filter((c) => !c.ok).length}곳에서 시간이 모자랍니다 · AI 호출 0회`}
        </span>
        {compact && <><span className="spacer" />
          <button className="btn link small" onClick={() => setMore((v) => !v)} aria-expanded={more}>{more ? '접기' : '마감별 자세히'}</button></>}
      </div>
      {shown.length > 0 && <div className="checkpoints">
        {shown.map((c) => (
          <div key={c.deadline} className={`cp ${c.ok ? '' : 'short'}`}>
            <div className="cp-date">{fmtW(c.deadline)}까지</div>
            <div className="cp-bar"><div style={{ width: `${Math.min(100, (c.required / Math.max(c.capacity, 0.5)) * 100)}%` }} /></div>
            <div className="cp-num">필요 {c.required}h / 가용 {c.capacity}h</div>
          </div>
        ))}
      </div>}
    </div>
  );
}

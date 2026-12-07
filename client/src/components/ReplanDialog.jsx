// "실제 공부 반영해 다시 계획" 확인 창 (3단계).
// 타이머 기록을 기본값으로 채우고, 사용자가 확인·수정한 뒤 보낸다.
// 고친 칸은 "직접 수정"으로 표시한다 (타이머 기록 자체는 바꾸지 않음 → 기록과 입력이 섞이지 않음).
// 보내는 요청은 처음과 똑같은 /api/plan 이다. 판정도 똑같이 서버 검증기가 한다.
import { useEffect, useMemo, useState } from 'react';
import { buildReplan, defaults } from '../lib/replan.js';
import { hoursOn, fmtW } from '../lib/date.js';
import { fmtHM } from '../lib/timer.js';

const num = (v) => (v === '' ? 0 : Number(v));

export default function ReplanDialog({ tasks, settings, byTitle, todayStudied, onRun, onClose }) {
  const cap = hoursOn(settings.today, settings) ?? 0;
  const init = useMemo(() => defaults(tasks, byTitle, cap, todayStudied), [tasks, byTitle, cap, todayStudied]);
  const [done, setDone] = useState(() => new Map(init.done));
  const [todayLeft, setTodayLeft] = useState(init.todayLeft);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const out = buildReplan(tasks, settings, done, todayLeft);
  const edited = [...done].some(([id, h]) => h !== init.done.get(id)) || todayLeft !== init.todayLeft;
  const left = new Map(out.tasks.map((t) => [t.id, t.estimatedHours]));

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog replan" role="dialog" aria-label="실제 공부 반영 재계획">
        <header className="dialog-head">
          <h3>실제 공부 반영해 다시 계획</h3>
          <button className="icon" onClick={onClose} aria-label="닫기">×</button>
        </header>
        <p className="muted small">
          과제마다 <b>남은 시간 = 예상 − 공부한 시간</b>으로 바꿔 처음과 같은 과정(사전 검사 → AI 계획 → 검증기 R1~R5 → 재요청)으로 다시 만듭니다.
          원래 예상 시간과 타이머 기록은 바뀌지 않습니다.
        </p>

        <table className="replan-table">
          <thead><tr><th>과제</th><th>예상</th><th>타이머 누적</th><th>반영할 공부 시간</th><th>남음</th></tr></thead>
          <tbody>
            {tasks.map((t) => {
              const v = done.get(t.id) ?? 0;
              const mine = v !== init.done.get(t.id);
              const timer = byTitle.get(t.title.trim()) ?? 0;
              return (
                <tr key={t.id}>
                  <td className="rp-title">{t.title}</td>
                  <td>{t.estimatedHours}h</td>
                  <td className="muted">{timer > 0 ? fmtHM(timer) : '—'}</td>
                  <td>
                    <input type="number" step="0.5" min="0" max={t.estimatedHours} className="narrow" value={v}
                      aria-label={`${t.title} 반영할 공부 시간`}
                      onChange={(e) => setDone((m) => new Map(m).set(t.id, num(e.target.value)))} />
                    {mine && <span className="tag-edit">직접 수정</span>}
                  </td>
                  <td>{left.has(t.id) ? <b>{left.get(t.id)}h</b> : <span className="done-tag">완료 → 제외</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="cap-row">
          <span>오늘 {fmtW(settings.today)} 더 공부할 수 있는 시간</span>
          <input type="number" step="0.5" min="0" max="24" className="narrow" value={todayLeft}
            aria-label="오늘 더 공부할 수 있는 시간" onChange={(e) => setTodayLeft(num(e.target.value))} />
          <span>시간</span>
          {todayLeft !== init.todayLeft && <span className="tag-edit">직접 수정</span>}
        </div>
        <div className="muted small">기본값 = 오늘 가용 {cap}h − 오늘 타이머 기록 {fmtHM(todayStudied)}(0.5h 단위 올림). 공부한 시간은 0.5h 단위로 내림해서 반영합니다.</div>

        {edited && <div className="notice amber small">타이머와 다른 값을 직접 넣었습니다. 결과 화면에 "직접 수정 포함"으로 표시됩니다.</div>}

        <footer className="row gap replan-foot">
          <span>남은 공부 <b>{out.totalLeft}시간</b> · 과제 {out.tasks.length}개{out.finished.length > 0 && ` (완료 ${out.finished.length}개 제외)`}</span>
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>닫기</button>
          <button className="btn primary" disabled={out.tasks.length === 0}
            onClick={() => onRun({ tasks: out.tasks, settings: out.settings,
              replan: { finished: out.finished, totalLeft: out.totalLeft, todayLeft: out.settings.overrides[settings.today], edited } })}>
            {out.tasks.length === 0 ? '남은 과제가 없습니다' : '재계획 생성'}
          </button>
        </footer>
      </div>
    </div>
  );
}

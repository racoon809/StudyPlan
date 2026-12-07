// 순공부 타이머 (3단계, 멘토 예시 화면 오른쪽 아래).
// 시작/정지만 한다. 시간을 손으로 "추가"하는 버튼은 일부러 없다 → 기록에 가짜 숫자가 들어갈 길을 막음.
// 규칙(1분 미만 버림, 실제 날짜, 브라우저에만 저장)은 lib/timer.js 에 있다.
import { useEffect, useState } from 'react';
import { hoursOf, hoursOnDate, fmtHM, localDate } from '../lib/timer.js';
import { fmtW } from '../lib/date.js';
import Icon from './Icon.jsx';

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':');
};
const hm = (ms) => new Date(ms).toTimeString().slice(0, 5);

export default function StudyTimer({ tasks, timer, notice, onStart, onStop, onCancel, onRemove, onClear,
  appToday, planToday, onReplan, canReplan, savedTo = '브라우저' }) {
  const [now, setNow] = useState(Date.now());
  const [taskId, setTaskId] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    if (!timer.running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timer.running]);

  const today = localDate(now);
  const todayRecs = timer.records.filter((r) => r.date === today);
  const studied = hoursOnDate(timer.records, today);
  const long = timer.running && now - timer.running.start > 12 * 3_600_000;
  const pick = tasks.find((t) => t.id === taskId);

  return (
    <section className="card timer">
      <div className="card-head">
        <h2><span className="h-ico green"><Icon name="clock" /></span>순공부 타이머</h2>
        <span className="muted small">{savedTo === '계정' ? '계정에 저장' : '이 브라우저에만 저장'} · 1분 미만은 기록 안 함</span>
      </div>

      <div className={`timer-clock ${timer.running ? 'on' : ''}`} aria-live="off">
        {timer.running ? clock(now - timer.running.start) : '00:00:00'}
      </div>
      <div className="timer-what muted small">
        {timer.running ? `측정 중: ${timer.running.taskTitle ?? '과제 선택 안 함'} · ${hm(timer.running.start)} 시작` : '무엇을 공부할지 고르고 시작하세요'}
      </div>
      {long && <div className="notice amber small">12시간 넘게 켜져 있습니다. 끄는 것을 잊었다면 "취소(기록 안 함)"를 누르세요.</div>}

      {!timer.running && (
        <div className="timer-pick">
          <select value={taskId} onChange={(e) => setTaskId(e.target.value)} aria-label="공부할 과제">
            <option value="">과제 선택 안 함 (순공부에만 포함)</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.title || '(제목 없음)'}</option>)}
          </select>
        </div>
      )}
      {/* iOS 스톱워치 배치: 왼쪽 회색 = 취소(기록 안 함), 오른쪽 = 시작(초록) / 정지(빨강) */}
      <div className="timer-ctl">
        <button className="round gray" onClick={onCancel} disabled={!timer.running} title="기록하지 않고 멈춤">취소</button>
        {timer.running
          ? <button className="round red" onClick={onStop} title="멈추고 기록 (1분 이상만)">정지</button>
          : <button className="round green" onClick={() => onStart(pick)}>시작</button>}
      </div>
      {timer.running && <div className="muted small center">정지 = 기록 · 취소 = 기록 안 함</div>}
      {notice && <div className="muted small">{notice}</div>}

      <div className="timer-sum">
        <div>오늘 {fmtW(today)} 순공부 <b>{fmtHM(studied)}</b> <span className="muted small">({todayRecs.length}회)</span></div>
        {planToday != null && appToday === today && (
          <div className="muted small">오늘 계획 {planToday}시간 중 {fmtHM(studied)} 기록</div>
        )}
        {appToday !== today && (
          <div className="muted small">※ 앱의 '오늘'은 {fmtW(appToday)}(설정값)라 실제 날짜와 다릅니다. 기록은 실제 날짜로 남습니다.</div>
        )}
      </div>

      {todayRecs.length > 0 && (
        <ul className="timer-recs">
          {todayRecs.slice().reverse().map((r) => (
            <li key={r.id}>
              <span className="muted">{hm(r.start)}–{hm(r.end)}</span>
              <span className="rec-title">{r.taskTitle ?? '과제 없음'}</span>
              <b>{fmtHM(hoursOf(r))}</b>
              <button className="x" title="이 기록 삭제" onClick={() => onRemove(r.id)}>×</button>
            </li>
          ))}
        </ul>
      )}

      <div className="row gap timer-foot">
        <button className="btn" onClick={onReplan} disabled={!canReplan}
          title="과제별 남은 시간 = 예상 − 공부한 시간 으로 바꿔 같은 검증 과정으로 다시 계획">
          실제 공부 반영해 다시 계획
        </button>
        <span className="spacer" />
        {timer.records.length > 0 && (
          <button className={`btn small ${confirmClear ? 'danger' : 'ghost'}`}
            onClick={() => { if (confirmClear) { onClear(); setConfirmClear(false); } else setConfirmClear(true); }}
            onBlur={() => setConfirmClear(false)}>
            {confirmClear ? `정말 ${timer.records.length}건 모두 지우기` : '기록 전체 지우기'}
          </button>
        )}
      </div>
    </section>
  );
}

// 첫 접속 안내 (멘토 피드백 2): 긴 설명 없이 "지금 할 일" 하나만 강조하는 3단계 띠.
// 단계 판정은 lib/guide.js. 각 단계에 그 자리에서 바로 할 수 있는 버튼을 붙인다.
import { guideSteps } from '../lib/guide.js';

export default function StartGuide({ taskCount, result, timer, canRun, busy, onAddToday, onSentence, onDemo, onGenerate, onTimer, onHide }) {
  const g = guideSteps({ taskCount, resultStatus: result?.status, records: timer.records.length, running: !!timer.running });
  if (g.allDone) return null;
  const steps = [
    { title: '일정 넣기', desc: '캘린더 날짜를 누르거나, 문장으로 한 번에',
      act: <><button className="btn primary small" onClick={onAddToday}>오늘 날짜에 추가</button>
        <button className="btn small" onClick={onSentence}>문장으로 입력 (AI)</button>
        <button className="btn link small" onClick={onDemo}>데모로 둘러보기</button></> },
    { title: 'AI 계획 생성', desc: 'AI가 짜고, 코드가 규칙 5개로 검사합니다',
      act: <button className="btn primary small" onClick={onGenerate} disabled={!canRun || busy}>{busy ? '생성 중…' : 'AI 학습 계획 생성'}</button> },
    { title: '타이머로 기록', desc: '공부한 만큼 기록하고, 덜 했으면 다시 계획',
      act: <button className="btn primary small" onClick={onTimer}>타이머로 가기</button> },
  ];
  return (
    <section className="guide" aria-label="시작 안내">
      <ol className="guide-steps">
        {steps.map((s, i) => (
          <li key={s.title} className={g.done[i] ? 'done' : i === g.current ? 'now' : 'later'} aria-current={i === g.current ? 'step' : undefined}>
            <span className="guide-num" aria-hidden="true">{g.done[i] ? '✓' : i + 1}</span>
            <div className="guide-body">
              <b>{s.title}</b>
              <span className="guide-desc">{s.desc}</span>
              {i === g.current && <div className="guide-act">{s.act}</div>}
            </div>
          </li>
        ))}
      </ol>
      <button className="icon guide-hide" onClick={onHide} title="안내 숨기기" aria-label="시작 안내 숨기기">×</button>
    </section>
  );
}

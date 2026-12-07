// 상단 요약 카드 3개 (멘토 예시 화면). 입력값과 실제 기록에서 바로 계산되는 것만 보여 준다.
//   순공부 시간 = 타이머 기록의 합 (실제 날짜 기준). 기록이 없으면 0분 — 예시 숫자를 넣지 않는다.
import { hoursOn, daysBetween, fmtW } from '../lib/date.js';
import { fmtHM } from '../lib/timer.js';
import Icon from './Icon.jsx';

export default function SummaryCards({ tasks, settings, todayPlanned, replan, studied, studiedDate, running }) {
  const cap = hoursOn(settings.today, settings);
  const next = tasks.filter((t) => t.deadline && t.deadline >= settings.today)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const dday = next ? daysBetween(settings.today, next.deadline) : null;
  const more = tasks.filter((t) => t.deadline && t.deadline >= settings.today).length - 1;
  // 카드 = 아이콘 타일 + (라벨 · 큰 숫자 · 설명). 색은 카드마다 하나만: 목표 파랑, 순공부 초록, 일정 주황
  const Card = ({ tone, icon, label, value, sub, extra }) => (
    <div className={`sum-card ${tone}`}>
      <span className="sum-ico"><Icon name={icon} size={20} /></span>
      <div className="sum-body">
        <div className="sum-label">{label}</div>
        <div className="sum-value">{value}{extra}</div>
        <div className="sum-sub">{sub}</div>
      </div>
    </div>
  );

  return (
    <div className="summary">
      <Card tone="blue" icon="target" label="오늘의 학습 목표"
        value={todayPlanned != null ? `${todayPlanned}시간` : `${cap ?? 0}시간`}
        sub={todayPlanned != null ? (replan ? '재계획(검증 통과) 기준' : 'AI 계획(검증 통과) 기준') : `오늘 ${fmtW(settings.today)} 공부 가능 시간`} />
      <Card tone="green" icon="clock" label="순공부 시간" value={fmtHM(studied)}
        extra={running && <span className="live-dot" title="측정 중" />}
        sub={`오늘 ${fmtW(studiedDate)} 타이머 기록 합계${running ? ' · 측정 중(정지하면 반영)' : ''}`} />
      <Card tone="orange" icon="calendar" label="다가오는 일정"
        value={next ? (dday === 0 ? 'D-Day' : `D-${dday}`) : '없음'}
        sub={next ? `${next.title || '(제목 없음)'} · ${fmtW(next.deadline)}${more > 0 ? ` 외 ${more}개` : ''}` : '캘린더에서 날짜를 눌러 추가하세요'} />
    </div>
  );
}

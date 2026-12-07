// 하단 왼쪽: AI 추천 학습 계획 (멘토 예시 화면)
// 원칙: 검증기를 통과한(PASSED) 계획만 "추천"이라고 부른다. 실패한 계획은 추천 목록에 넣지 않는다.
import { fmtW } from '../lib/date.js';
import { TYPE_STYLE } from '../lib/ui.js';
import PriorityList from './PriorityList.jsx';
import RunControls from './RunControls.jsx';
import Icon from './Icon.jsx';

function sessionsFrom(plan, from) {
  const days = (plan?.days ?? []).filter((d) => d.date >= from && d.sessions?.length).sort((a, b) => a.date.localeCompare(b.date));
  return days[0] ?? null; // 오늘 배정이 없으면 가장 가까운 다음 날
}

export default function AiPlanPanel({ result, stale, tasks, settings, options, onOptions, health, onRun, busy, canRun, hasTasks }) {
  const task = new Map(tasks.map((t) => [t.id, t]));
  const passed = result?.status === 'PASSED' && !stale;
  const day = passed ? sessionsFrom(result.plan, settings.today) : null;
  const altDay = result?.alternative ? sessionsFrom(result.alternative.plan, settings.today) : null;

  const list = (d, kind) => (
    <ul className={`rec-list ${kind}`}>
      {d.sessions.map((s, i) => {
        const t = task.get(s.taskId);
        return (
          <li key={i}>
            <i style={{ background: (TYPE_STYLE[t?.type] ?? TYPE_STYLE.assignment).color }} />
            <span className="rec-title">{t?.title ?? s.taskId}</span>
            <b>{s.hours}시간</b>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section className="card ai-panel">
      <header className="card-head">
        <h2><span className="h-ico blue"><Icon name="spark" /></span>AI 추천 학습 계획</h2>
        <span className="hint">마감일·중요도 기반 · 검증 통과 계획만 추천</span>
      </header>

      {!result && <p className="muted small">일정을 넣고 아래 버튼을 누르면 AI가 계획을 만들고, 코드 검증기가 규칙 위반을 검사합니다.</p>}
      {result && stale && <p className="notice amber small">일정이 바뀌었습니다. 다시 생성해야 새 일정이 반영됩니다.</p>}

      {passed && day && (
        <>
          <div className="rec-head">{day.date === settings.today ? `오늘 ${fmtW(day.date)}` : `다음 학습일 ${fmtW(day.date)}`} 추천</div>
          {list(day, 'ai')}
          <p className="muted small">다른 날짜는 캘린더에서 날짜를 눌러 확인하세요.</p>
        </>
      )}
      {result?.status === 'FAILED_MAX_RETRIES' && !stale && (
        <>
          <p className="notice bad small">검증을 통과한 AI 계획이 없어 추천하지 않습니다. 캘린더의 빨간 표시가 남은 위반입니다.</p>
          {altDay && (
            <>
              <div className="rec-head alt">참고용 EDF 대안 · {fmtW(altDay.date)} <span className="ai-tag gray">AI 아님</span></div>
              {list(altDay, 'edf')}
            </>
          )}
        </>
      )}
      {result?.status === 'INFEASIBLE' && !stale && <p className="notice amber small">시간이 부족해 어떤 계획도 만들 수 없습니다. 아래 상태 바의 부족 지점을 확인하세요.</p>}
      {(result?.status === 'LLM_ERROR' || result?.status === 'NETWORK_ERROR') && <p className="notice small dark-note">AI를 호출하지 못해 계획이 없습니다.</p>}

      {result?.priority && !stale && (
        <details className="prio-details">
          <summary>우선순위와 근거 보기 (AI 판단)</summary>
          <PriorityList priority={result.priority} tasks={tasks} />
        </details>
      )}

      <button className="btn primary wide gen-btn" onClick={onRun} disabled={busy || !canRun}>
        {busy ? 'AI 호출 + 검증 중…' : 'AI 학습 계획 생성'}
      </button>
      {!canRun && !busy && <div className="muted small">{hasTasks ? '입력 오류를 먼저 고쳐 주세요 (캘린더의 날짜 창·목록에 빨간 표시)' : '캘린더에서 날짜를 눌러 일정을 추가하거나, 문장으로 입력해 주세요'}</div>}

      <details className="adv">
        <summary>고급 설정 (실험·시연용: 프롬프트 버전, 검증 재요청, 실행 모드)</summary>
        <RunControls options={options} onOptions={onOptions} health={health} />
      </details>
    </section>
  );
}

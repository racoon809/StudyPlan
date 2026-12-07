// 화면 맨 아래에 붙어 있는 검증 상태 바 (멘토 예시: "AI 학습 계획 검증 완료 · 검증 상세 보기")
// 항상 보이게(sticky) 해서, 캘린더를 보는 중에도 "지금 이 계획이 검증을 통과했는가"를 숨기지 않는다.
import { Fragment, useEffect, useState } from 'react';
import { fmtW } from '../lib/date.js';

export function Elapsed() {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  return <b className="elapsed">{t}초</b>;
}

function sourceOf(result) {
  const s = new Set((result?.attempts ?? []).map((a) => a.source));
  if (s.has('cache')) return '저장된 응답 재생 (replay)';
  if (s.has('mock')) return 'mock 고정 응답';
  if (s.has('live')) return '실제 호출 (live)';
  return null;
}

export default function VerifyBar({ result, stale, busy, onCancel, onDetail, detailOpen = false, view, onView, onRegenerate, canRegenerate }) {
  if (busy) {
    return (
      <div className="vbar wait">
        <div className="spinner" />
        <span>AI 호출 + 코드 검증 중… (요청 1건당 최대 5회 호출) <Elapsed /></span>
        <span className="spacer" />
        <button className="btn small" onClick={onCancel}>취소</button>
      </div>
    );
  }
  if (!result) return null;

  const plan = result.attempts?.filter((a) => a.stage === 'plan') ?? [];
  const firstBad = plan[0] && !plan[0].ok ? plan[0].violations.length : 0;
  const src = sourceOf(result);
  let tone = 'dark'; let icon = '⚠'; let text = '';
  // 핵심 메시지를 문장 대신 단계 칩으로: [1차 위반 3] → 재요청 → [2차 통과]
  const steps = (result.status === 'PASSED' || result.status === 'FAILED_MAX_RETRIES') && plan.length > 0 ? (
    <span className="vsteps" aria-hidden="true">
      {plan.map((a, i) => (
        <Fragment key={a.attempt}>
          {i > 0 && <span className="vs-arrow">→ 재요청 →</span>}
          <span className={`vs ${a.ok ? 'ok' : 'bad'}`}>{a.attempt}차 {a.ok ? '통과' : `위반 ${a.violations.length}`}</span>
        </Fragment>
      ))}
    </span>
  ) : null;
  let title = '';

  switch (result.status) {
    case 'PASSED':
      tone = 'ok'; icon = '✓'; title = 'AI 학습 계획 검증 완료';
      text = firstBad
        ? `AI 학습 계획 검증 완료 · 1차 시도에서 위반 ${firstBad}건 발견 → 위반 내용으로 재요청 → ${result.bestAttempt}차에서 R1~R5 위반 0건`
        : `AI 학습 계획 검증 완료 · R1~R5 위반 0건 (${result.bestAttempt}차 시도)`;
      break;
    case 'FAILED_MAX_RETRIES':
      tone = 'bad'; icon = '✕'; title = result.plan ? '검증 실패 · 그대로 따르지 마세요' : '';
      text = result.plan
        ? `검증 실패 · ${plan.length}회 시도 후에도 위반 ${result.remainingViolations.length}건 남음 — 캘린더의 빨간 표시, 이 계획을 그대로 따르지 마세요`
        : `검증 실패 · AI가 ${result.stage === 'priority' ? '올바른 우선순위를' : '읽을 수 있는 계획을'} 만들지 못했습니다`;
      break;
    case 'INFEASIBLE': {
      tone = 'amber'; icon = '!';
      const s = result.shortages[0];
      text = `계획 불가능 (AI 호출 0회) · ${fmtW(s.deadline)}까지 필요 ${s.required}h / 가용 ${s.capacity}h — ${s.shortage}h 부족`;
      break;
    }
    case 'LLM_ERROR': text = `AI 호출 실패 · ${result.message} · 시연 중이면 고급 설정에서 "저장된 응답 재생"으로 전환`; break;
    case 'INVALID_INPUT': tone = 'bad'; icon = '✕'; text = `입력 오류 ${result.errors?.length ?? 0}건 · 캘린더 날짜 창이나 목록의 빨간 칸을 고쳐 주세요`; break;
    default: text = result.message ?? result.status;
  }

  return (
    <div className={`vbar ${tone} ${stale ? 'stale' : ''}`} role="status">
      <span className="vbar-icon">{icon}</span>
      <span className="vbar-text">
        {stale && <span className="vtag">일정이 바뀜 · 다시 생성 필요</span>}
        {result.replan && <span className="vtag replan">재계획 · 실제 공부 반영</span>}
        {steps ? (
          <>
            <b className="vtitle">{title}</b>{steps}
            <span className="vhint">{result.status === 'PASSED' ? 'R1~R5 위반 0건' : `남은 위반 ${result.remainingViolations.length}건 · 캘린더의 빨간 표시`}</span>
            <span className="sr-only">{text}</span>
          </>
        ) : text}
      </span>
      <span className="spacer" />
      {stale && onRegenerate && (
        <button className="btn small primary" onClick={onRegenerate} disabled={!canRegenerate} title="바뀐 일정으로 다시 생성·검증">다시 생성</button>
      )}
      {src && <span className={`pill ${src.startsWith('실제') ? '' : 'warnpill strong'}`}>{src}</span>}
      {result.alternative && (
        <button className="btn small" onClick={() => onView(view === 'edf' ? 'ai' : 'edf')}>
          {view === 'edf' ? 'AI 계획 보기' : 'EDF 대안 보기 (참고)'}
        </button>
      )}
      <button className="btn small" onClick={onDetail} aria-expanded={detailOpen} aria-controls="verify-detail">{detailOpen ? '검증 상세 접기' : '검증 상세 보기'}</button>
    </div>
  );
}

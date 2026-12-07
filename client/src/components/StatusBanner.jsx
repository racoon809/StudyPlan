// 결과 상태 5종(+네트워크 오류)을 한눈에. 실패는 절대 성공처럼 보이지 않게.
import { fmtW } from '../lib/date.js';

const META = {
  PASSED: { cls: 'ok', icon: '✓', title: '검증 통과', sub: '코드 검증기가 R1~R5 위반 0건을 확인한 계획입니다' },
  INFEASIBLE: { cls: 'amber', icon: '!', title: '계획 불가능 (AI 호출 안 함)', sub: '어떤 계획으로도 시간이 부족합니다' },
  FAILED_MAX_RETRIES: { cls: 'bad', icon: '✕', title: '검증 실패 — 이 계획을 그대로 따르지 마세요', sub: '' },
  LLM_ERROR: { cls: 'dark', icon: '⚠', title: 'AI 호출 실패', sub: '네트워크·호출 한도 문제입니다. 계획을 판정하지 못했습니다' },
  INVALID_INPUT: { cls: 'bad', icon: '✕', title: '입력 오류', sub: '표의 빨간 칸을 고쳐 주세요' },
  NETWORK_ERROR: { cls: 'dark', icon: '⚠', title: '서버 연결 실패', sub: '' },
};

export default function StatusBanner({ result, stale }) {
  if (!result) return null;
  const m = META[result.status] ?? { cls: 'dark', icon: '?', title: result.status, sub: '' };
  const planCalls = result.attempts?.filter((a) => a.stage === 'plan').length ?? 0;
  // 응답 출처를 숨기지 않는다: 실제 호출 / 저장된 응답 재생 / mock 고정 응답
  const sources = new Set((result.attempts ?? []).map((a) => a.source));
  const sourcePill = sources.has('cache') ? ['저장된 응답 재생 (replay)', 'warnpill strong']
    : sources.has('mock') ? ['mock 고정 응답', 'warnpill'] : sources.has('live') ? ['실제 호출 (live)', ''] : null;

  return (
    <div className={`banner ${m.cls}`}>
      <div className="banner-icon">{m.icon}</div>
      <div className="banner-body">
        <div className="banner-title">{m.title}</div>
        <div className="banner-sub">
          {result.status === 'FAILED_MAX_RETRIES'
            ? result.message
            : result.status === 'PASSED'
              ? `${m.sub} · 계획 ${planCalls}회 시도 중 ${result.bestAttempt}차에서 통과`
              : result.message ?? m.sub}
        </div>

        {result.status === 'FAILED_MAX_RETRIES' && (
          <div className="banner-detail">
            {result.stage === 'plan' && result.plan
              ? <>캘린더는 <b>{result.bestAttempt}차 시도</b>(위반이 가장 적은 시도)를 보여 줍니다. 빨간 표시(칸 또는 캘린더 위 목록)가 남은 위반입니다.</>
              : <>{result.stage === 'priority' ? '우선순위' : '계획'} 단계에서 읽을 수 있는 결과를 얻지 못해 AI 계획을 표시하지 않습니다.</>}
            {result.alternative && <> 캘린더 위 <b>EDF 대안 (참고)</b>를 누르면 기계적 대안 계획(AI 아님)을 볼 수 있습니다.</>}
            <ul>{result.remainingViolations?.slice(0, 4).map((v, i) => <li key={i}>{v.message}</li>)}</ul>
          </div>
        )}
        {result.status === 'INFEASIBLE' && (
          <ul className="banner-detail">
            {result.shortages.map((s) => (
              <li key={s.deadline}>{fmtW(s.deadline)}까지: 필요 {s.required}h · 가용 {s.capacity}h · <b>{s.shortage}h 부족</b> ({s.taskIds.join(', ')})</li>
            ))}
          </ul>
        )}
        {result.status === 'LLM_ERROR' && (
          <div className="banner-detail">단계: {result.stage} · <code>run {result.runId}</code> · 시연 중이면 replay/mock 모드로 전환하세요</div>
        )}
        {result.status === 'INVALID_INPUT' && (
          <ul className="banner-detail">{result.errors?.slice(0, 5).map((e, i) => <li key={i}>{e.message}</li>)}</ul>
        )}
      </div>
      <div className="banner-meta">
        {sourcePill && <span className={`pill ${sourcePill[1]}`}>{sourcePill[0]}</span>}
        {result.promptVersion && <span className="pill">{result.promptVersion}</span>}
        {result.validation === 'off' && <span className="pill warnpill">검증 재요청 끔</span>}
        <span className="pill">AI 호출 {result.calls ?? 0}회</span>
        {stale && <span className="pill warnpill">입력이 바뀜 · 다시 생성 필요</span>}
      </div>
    </div>
  );
}

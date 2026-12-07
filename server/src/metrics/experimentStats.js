// 실험 rows.jsonl → 버전별 건수 (summarize.js 가 표로 만든다). 순수 함수 → test/experimentStats.test.js
//
// 세 가지를 섞지 않는다
//  1. 호출 오류 (LLM_ERROR: 한도·네트워크·빈 응답) — AI 가 "틀린" 것이 아니라 답을 못 받은 것
//     - 1차 응답 전에 끊김  → 1차 통과율 분모에서도 빠짐
//     - 재요청 도중에 끊김  → 1차 결과는 있으므로 1차 통계에는 들어가고, 최종 통과율 분모에서는 빠짐
//  2. 초기 오답 (1차 시도가 검증 실패: 위반 또는 읽을 수 없음)
//  3. 재요청 결과: 초기 오답 N건 → 수정 M건 / 한도까지 미수정 K건 / 재요청 중 호출 오류 E건   (N = M + K + E)
// 예상과 다른 결과가 나와도 이 함수는 아무것도 보정하지 않는다 (있는 그대로 센다)

export const RETRY_STYLE = { v1: '같은 프롬프트로 다시 뽑기', v2: '같은 프롬프트로 다시 뽑기', v3: '같은 프롬프트로 다시 뽑기', v4: '위반 내용을 알려 주고 다시 요청' };

export function versionStats(rows) {
  const firstRows = rows.filter((r) => r.first);                                  // 1차 응답을 받은 실행
  const done = rows.filter((r) => r.status === 'PASSED' || r.status === 'FAILED_MAX_RETRIES');   // 호출 오류 없이 끝난 실행
  const callErrors = rows.filter((r) => r.status === 'LLM_ERROR');
  const wrong = firstRows.filter((r) => !r.first.ok);                             // 초기 오답
  const fixed = wrong.filter((r) => r.status === 'PASSED');
  return {
    runs: rows.length,
    firstN: firstRows.length,
    firstPass: firstRows.filter((r) => r.first.ok).length,
    finalN: done.length,
    finalPass: done.filter((r) => r.status === 'PASSED').length,
    callError: {
      total: callErrors.length,
      beforeFirst: callErrors.filter((r) => !r.first).length,
      duringRetry: callErrors.filter((r) => r.first).length,
      discarded429: rows.reduce((s, r) => s + (r.discarded?.length ?? 0), 0),   // 429 로 버리고 다시 한 시도 (회차 수에는 안 들어감)
    },
    retry: {
      initialWrong: wrong.length,
      unreadableFirst: wrong.filter((r) => !r.first.readable).length,
      fixed: fixed.length,
      fixedAt2: fixed.filter((r) => r.passedAt === 2).length,
      fixedAt3: fixed.filter((r) => r.passedAt === 3).length,
      notFixed: wrong.filter((r) => r.status === 'FAILED_MAX_RETRIES').length,
      interrupted: wrong.filter((r) => r.status === 'LLM_ERROR').length,
    },
    models: [...new Set(rows.map((r) => r.model).filter(Boolean))],
  };
}

/** "초기 오답 N건 중 재요청으로 M건 수정" 한 줄 (보고서·ai-log 에 그대로 옮길 문장) */
export function retrySentence(v, s) {
  const r = s.retry;
  if (!s.firstN) return `${v}: 1차 응답을 받은 실행 없음 (호출 오류 ${s.callError.total}건)`;
  if (!r.initialWrong) return `${v}: 1차 응답 ${s.firstN}건 모두 통과 → 초기 오답 0건 (재요청 효과를 잴 표본 없음)`;
  const rest = [r.notFixed && `한도(3회)까지 미수정 ${r.notFixed}건`, r.interrupted && `재요청 중 호출 오류 ${r.interrupted}건`].filter(Boolean);
  return `${v}: 초기 오답 ${r.initialWrong}건 중 재요청으로 ${r.fixed}건 수정${rest.length ? ` (${rest.join(', ')})` : ''} — 재요청 방식: ${RETRY_STYLE[v] ?? '?'}`;
}

// 첫 접속 안내: "① 일정 넣기 → ② AI 계획 생성 → ③ 타이머로 기록" 중 어디까지 했는지 (순수 함수 → 테스트로 고정)
// 화면은 현재 단계만 강조하고, 셋 다 끝나면 안내 자체가 사라진다. 사용자가 "숨기기"를 누르면 다시 안 보임
export const GUIDE_KEY = 'studyplan.guide.hidden';

// 일정이 하나도 없을 때 캘린더 '오늘' 칸에 보이는 안내 (멘토 피드백: 칸 전체가 눌리므로 '+' 버튼처럼 보이는 문구를 쓰지 않음)
export const EMPTY_CAL_HINT = '날짜를 눌러 일정 추가';

export function guideSteps({ taskCount, resultStatus, records, running }) {
  const done = [
    taskCount > 0,
    resultStatus === 'PASSED',                     // "검증 통과"한 계획이 있어야 완료 (실패·불가능은 아직)
    records > 0 || running,
  ];
  const current = done.findIndex((d) => !d);       // -1 = 모두 완료
  return { done, current, allDone: current === -1 };
}

export const loadHidden = (s = globalThis.localStorage) => { try { return s?.getItem(GUIDE_KEY) === '1'; } catch { return false; } };
export const saveHidden = (v, s = globalThis.localStorage) => { try { v ? s?.setItem(GUIDE_KEY, '1') : s?.removeItem(GUIDE_KEY); } catch { /* 저장소 없음 */ } };

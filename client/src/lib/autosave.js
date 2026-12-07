// 회원 자동 저장 예약 (순수 로직 → test/autosave.test.js 로 고정)
//   - 타이머 시작·정지·취소·기록 삭제처럼 잃으면 안 되는 변경(urgent) → 0ms, 바로 서버로
//   - 일정·설정 편집 → 600ms 묶음 (타자 칠 때마다 PUT 하지 않게)
//   - 창을 닫는 순간의 마지막 저장(pagehide → keepalive)은 App.jsx 의 별도 로직. 여기와 섞지 않는다
//
// 예전 버그 (멘토 피드백): App.jsx 가 delay 를 0/600 으로 계산해 놓고 setTimeout(…, 600) 으로 600 을 고정해 넣어서
// 타이머 시작·정지도 0.6초 뒤에 저장됐다. 창을 닫으면 pagehide 가 대신 보내 줘서 겉으로는 드러나지 않았음.
// → 계산과 예약을 이 함수 하나로 묶어, "계산한 값이 그대로 setTimeout 에 들어가는지"를 테스트로 확인한다.
export const SAVE_DELAY = Object.freeze({ urgent: 0, edit: 600 });

export const saveDelay = (urgent) => (urgent ? SAVE_DELAY.urgent : SAVE_DELAY.edit);

/**
 * @param {object} p
 * @param {boolean} p.urgent      타이머 변경이면 true
 * @param {() => void} p.run      실제 저장 (PUT /api/data)
 * @param {Function} [p.setTimer] 테스트용 주입 (기본 setTimeout)
 * @param {Function} [p.clearTimer]
 * @returns {{ delay: number, cancel: () => void }}
 */
export function scheduleSave({ urgent, run, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const delay = saveDelay(urgent);
  const id = setTimer(run, delay);
  return { delay, cancel: () => clearTimer(id) };
}

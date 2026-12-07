// 비회원(게스트) 데이터: 이 브라우저의 localStorage 에만 저장
//   일정·설정 → 'studyplan.guest.v1',  타이머 → 'studyplan.timer.v1' (lib/timer.js, 3단계부터 쓰던 자리 그대로)
// 회원가입·"합치기" 로그인에 성공하면 서버로 옮겨졌으므로 이 브라우저의 비회원 사본은 비운다
//   → 공용 PC 에 남지 않고, 같은 데이터를 두 번 합치는 일도 없다
import * as T from './timer.js';

export const GUEST_KEY = 'studyplan.guest.v1';

// 처음 온 사람의 기본 설정: 오늘 = 컴퓨터의 실제 날짜, 하루 4시간, 예외 날짜 없음
// (예전엔 데모 설정(11/24 고정, 데모용 예외 날짜)을 그대로 써서 새 사용자도 11/24에 머물렀음)
export const defaultSettings = (today = T.localDate(Date.now())) => ({ today, dailyHours: 4, overrides: {} });

// 저장해 둔 '오늘'이 실제 날짜보다 과거면 실제 날짜로 맞춘다 (다시 들어온 날 계획이 과거 날짜로 짜이지 않게)
// 미래로 직접 바꿔 둔 값은 그대로 둔다. 데모 과제 버튼은 이와 별개로 11/24 고정 입력을 쓴다 (replay 재현용)
export function rollToday(settings, today = T.localDate(Date.now())) {
  if (!settings?.today || settings.today < today) return { settings: { ...(settings ?? defaultSettings(today)), today }, rolled: !!settings?.today };
  return { settings, rolled: false };
}

export function loadGuest(fallbackSettings, storage = globalThis.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(GUEST_KEY) ?? 'null'); } catch { raw = null; }
  return {
    tasks: Array.isArray(raw?.tasks) ? raw.tasks : [],
    settings: raw?.settings && typeof raw.settings === 'object' ? raw.settings : fallbackSettings,
    timer: T.load(storage),
  };
}

export function saveGuest({ tasks, settings }, storage = globalThis.localStorage) {
  try { storage?.setItem(GUEST_KEY, JSON.stringify({ tasks, settings })); return true; } catch { return false; }
}

export function clearGuest(storage = globalThis.localStorage) {
  try { storage?.removeItem(GUEST_KEY); storage?.removeItem(T.STORE_KEY); } catch { /* 저장소를 못 쓰는 환경 */ }
}

/** 서버에 보낼 모양 */
export const toDoc = (tasks, settings, timer) => ({ tasks, settings, timer });

/** 비회원 데이터가 "옮길 만큼" 있는가 (일정·기록·측정 중 타이머) */
export const hasGuestData = (d) => d.tasks.length > 0 || d.timer.records.length > 0 || !!d.timer.running;

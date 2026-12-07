// 라이트/다크 모드. 화면 색은 전부 styles.css 의 색 변수(토큰)이고, 여기서는 <html data-theme="light|dark"> 만 바꾼다.
//
//   사용자 선택(pref)  : 'system' | 'light' | 'dark'   ← localStorage 에 저장 (기본 'system')
//   실제 적용(effective): 'light' | 'dark'             ← pref 가 system 이면 OS 설정(prefers-color-scheme)을 따른다
//
// index.html 의 짧은 스크립트가 React 가 뜨기 전에 같은 계산을 한 번 해서, 첫 화면이 하얗게 번쩍이는 것을 막는다.

export const THEME_KEY = 'studyplan.theme';
export const PREFS = ['system', 'light', 'dark'];

export function loadPref(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem(THEME_KEY);
    return PREFS.includes(v) ? v : 'system';
  } catch { return 'system'; }
}

export function savePref(pref, storage = globalThis.localStorage) {
  try { storage?.setItem(THEME_KEY, pref); return true; } catch { return false; }
}

export const resolve = (pref, systemDark) => (pref === 'system' ? (systemDark ? 'dark' : 'light') : pref);

export function apply(effective, root = globalThis.document?.documentElement) {
  if (!root) return;
  root.dataset.theme = effective;
  root.style.colorScheme = effective;            // 날짜 선택기·스크롤바 같은 브라우저 기본 부품도 같이 바뀜
}

// OS 설정이 바뀌면(예: 저녁에 자동 다크) 알려 준다. 해제 함수를 돌려준다.
export function watchSystem(onChange, mm = globalThis.matchMedia) {
  if (!mm) return () => {};
  const q = mm('(prefers-color-scheme: dark)');
  const h = (e) => onChange(e.matches);
  q.addEventListener?.('change', h);
  return () => q.removeEventListener?.('change', h);
}

export const systemIsDark = (mm = globalThis.matchMedia) => !!mm?.('(prefers-color-scheme: dark)').matches;

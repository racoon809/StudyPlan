// 화면 표시용 날짜 도우미. 'YYYY-MM-DD' 를 UTC 로만 다뤄 시간대 때문에 하루 밀리는 일을 막는다.
// (판정용 날짜 계산은 서버 utils/date.js 가 한다. 여기는 그리기 전용)
const W = ['일', '월', '화', '수', '목', '금', '토'];
const toUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toStr = (t) => new Date(t).toISOString().slice(0, 10);

export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toStr(toUTC(s)) === s;
export const addDays = (s, n) => toStr(toUTC(s) + n * 864e5);
export const weekday = (s) => W[new Date(toUTC(s)).getUTCDay()];
export const weekdayIdx = (s) => new Date(toUTC(s)).getUTCDay();
export const fmt = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}`; };
export const fmtW = (s) => `${fmt(s)}(${weekday(s)})`;
export const range = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const hoursOn = (date, settings) =>
  (settings.overrides && Object.hasOwn(settings.overrides, date) ? settings.overrides[date] : settings.dailyHours);

// ── 월간 캘린더용 (1단계) ─────────────────────────────────
export const ymOf = (s) => s.slice(0, 7);                         // '2026-12-02' → '2026-12'
export const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  return toStr(Date.UTC(y, m - 1 + n, 1)).slice(0, 7);
};
// 월요일 시작, 6주(42칸) 고정 → 달마다 높이가 변하지 않음
export const monthGrid = (ym) => {
  const first = `${ym}-01`;
  const start = addDays(first, -((weekdayIdx(first) + 6) % 7));
  return range(start, addDays(start, 41));
};
export const fmtLong = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}월 ${d}일 (${weekday(s)})`; };
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);

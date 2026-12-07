// 날짜 계산 전담 모듈.
// 원칙: 날짜·요일·기간 계산은 절대 LLM에게 맡기지 않고 여기서만 한다.
// 모든 날짜는 'YYYY-MM-DD' 문자열로 다룬다(시각·시간대 없음 → 시간대 버그 원천 차단).
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

dayjs.extend(customParseFormat);

export const DATE_FMT = 'YYYY-MM-DD';
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

// 엄격 파싱: '2026-02-30', '2026-1-5', '12/05' 같은 값은 모두 null
export function parseDate(str) {
  if (typeof str !== 'string') return null;
  const d = dayjs(str, DATE_FMT, true);
  return d.isValid() ? d : null;
}

export function isValidDate(str) {
  return parseDate(str) !== null;
}

function mustParse(str) {
  const d = parseDate(str);
  if (!d) throw new Error(`잘못된 날짜 형식: ${str} (YYYY-MM-DD 필요)`);
  return d;
}

export function addDays(str, n) {
  return mustParse(str).add(n, 'day').format(DATE_FMT);
}

// YYYY-MM-DD 는 문자열 비교 순서 = 날짜 순서
export function compareDate(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// start ~ end (양 끝 포함) 날짜 목록. end < start 이면 빈 배열
export function dateRange(start, end) {
  const out = [];
  let d = mustParse(start);
  const e = mustParse(end);
  while (!d.isAfter(e)) {
    out.push(d.format(DATE_FMT));
    d = d.add(1, 'day');
  }
  return out;
}

export function weekdayKo(str) {
  return WEEKDAY_KO[mustParse(str).day()];
}

// 사람이 읽는 메시지용: '2026-11-25' → '11/25(수)'
export function fmtKo(str) {
  const d = mustParse(str);
  return `${d.month() + 1}/${d.date()}(${WEEKDAY_KO[d.day()]})`;
}

// 결정 C-1: 마감 당일 배정 금지 → 공부 가능한 마지막 날은 마감 전날
export function lastStudyDay(deadline) {
  return addDays(deadline, -1);
}

// 결정 C-3: 기본값 + 날짜별 예외 (예외 값 0 도 유효: "그날은 공부 불가")
export function availableHours(date, settings) {
  const overrides = settings.overrides ?? {};
  return Object.hasOwn(overrides, date) ? overrides[date] : settings.dailyHours;
}

// settings.today ~ endInclusive 까지 가용 시간 총합 (사전 검사 INFEASIBLE 용)
export function capacityUntil(endInclusive, settings) {
  if (compareDate(endInclusive, settings.today) < 0) return 0;
  return dateRange(settings.today, endInclusive)
    .reduce((sum, d) => sum + availableHours(d, settings), 0);
}

// 결정 C-2: 0.5시간 단위의 양수인지
export function isPositiveHalfHour(n) {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && Number.isInteger(n * 2);
}

// 프롬프트 v3 에서 쓸 "날짜·요일·가용시간" 표. 코드가 계산해 AI에게 그대로 제공한다.
export function buildCalendar(settings, endInclusive) {
  return dateRange(settings.today, endInclusive).map((date) => ({
    date,
    weekday: weekdayKo(date),
    hours: availableHours(date, settings),
  }));
}

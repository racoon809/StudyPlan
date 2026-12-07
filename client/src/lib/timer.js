// 순공부 타이머 기록 (3단계). 화면 없이 테스트할 수 있도록 순수 함수만 둔다.
//
// 기록 원칙 (가짜 숫자 방지)
//   1. 기록은 오직 타이머의 시작→정지로만 생긴다. 손으로 시간을 "추가"하는 기능은 없다.
//   2. 1분 미만은 저장하지 않는다 (시연·테스트 중 실수로 누른 클릭이 쌓이지 않게).
//   3. 날짜는 컴퓨터의 실제 날짜(시작 시각 기준). 앱 설정의 '오늘'(데모는 11/24 고정)로 바꿔 적지 않는다.
//   4. 비회원은 브라우저(localStorage), 회원은 계정(/api/data)에 저장. 실험 로그(runs.jsonl)로는 절대 가지 않는다.
//   5. 기록마다 삭제할 수 있고, 전체 지우기가 있다 (시연 전 초기화).

export const MIN_MS = 60_000;
export const STORE_KEY = 'studyplan.timer.v1';
export const EMPTY = { running: null, records: [] };

// 실제 시각 → 'YYYY-MM-DD' (사용자 컴퓨터 시간대 기준)
export const localDate = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const hoursOf = (r) => (r.end - r.start) / 3_600_000;

export function start(state, task, now) {
  if (state.running) return state;                      // 이미 재는 중이면 무시 (두 개 동시 측정 없음)
  return { ...state, running: { taskTitle: task?.title?.trim() || null, start: now } };
}

// 정지: 1분 이상이면 기록 1건 추가. 미만이면 버리고 dropped=true 로 알려 준다.
export function stop(state, now) {
  const r = state.running;
  if (!r) return { state, dropped: false };
  const ms = now - r.start;
  if (ms < MIN_MS) return { state: { ...state, running: null }, dropped: true };
  const rec = { id: `r${r.start}`, taskTitle: r.taskTitle, start: r.start, end: now, date: localDate(r.start) };
  return { state: { running: null, records: [...state.records, rec] }, dropped: false };
}

export const remove = (state, id) => ({ ...state, records: state.records.filter((r) => r.id !== id) });

// 특정 날짜(실제 날짜)의 순공부 시간 (시간 단위, 반올림 없음)
export const hoursOnDate = (records, date) =>
  records.filter((r) => r.date === date).reduce((s, r) => s + hoursOf(r), 0);

// 과제 제목별 누적 시간. ID 가 아니라 제목으로 묶는다:
// 문장 입력을 다시 하면 ID(t1, t2…)는 새로 매겨지지만, 사용자가 보는 이름은 그대로이기 때문.
export function hoursByTitle(records) {
  const m = new Map();
  for (const r of records) if (r.taskTitle) m.set(r.taskTitle, (m.get(r.taskTitle) ?? 0) + hoursOf(r));
  return m;
}

// 저장된 값이 깨져 있어도 앱이 죽지 않게: 모양이 맞는 기록만 살린다.
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object') return EMPTY;
  const ok = (r) => r && typeof r.start === 'number' && typeof r.end === 'number' && r.end - r.start >= MIN_MS && typeof r.date === 'string';
  const records = Array.isArray(raw.records) ? raw.records.filter(ok) : [];
  const running = raw.running && typeof raw.running.start === 'number' ? raw.running : null;
  return { running, records };
}

export function load(storage = globalThis.localStorage) {
  try { return sanitize(JSON.parse(storage?.getItem(STORE_KEY) ?? 'null')); } catch { return EMPTY; }
}
export function save(state, storage = globalThis.localStorage) {
  try { storage?.setItem(STORE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export const fmtHM = (h) => {
  const m = Math.round(h * 60);
  return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
};

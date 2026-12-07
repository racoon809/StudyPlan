// 사용자 데이터 문서 = { tasks, settings, timer }  (비회원은 브라우저, 회원은 서버에 같은 모양으로 저장)
// 여기서는 "모양과 크기"만 정리한다. 마감·시간 같은 규칙 판정은 하지 않는다 → 그건 validator 의 일.
// (편집 중인 일정은 잠깐 규칙에 안 맞을 수 있으므로, 저장은 받아 주고 판정은 /api/check 가 한다)
export const LIMITS = { tasks: 200, records: 5000, overrides: 400, title: 100 };
const TYPES = new Set(['assignment', 'exam', 'project']);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const str = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
const numOrNull = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const emptyDoc = () => ({ tasks: [], settings: null, timer: { running: null, records: [] } });

/** 들어온 값을 안전한 모양으로 정리. 너무 크면 { error } */
export function cleanDoc(raw) {
  if (!isObj(raw)) return { doc: emptyDoc() };
  const tasksIn = Array.isArray(raw.tasks) ? raw.tasks : [];
  const recsIn = Array.isArray(raw.timer?.records) ? raw.timer.records : [];
  if (tasksIn.length > LIMITS.tasks) return { error: `일정은 최대 ${LIMITS.tasks}개까지 저장할 수 있습니다` };
  if (recsIn.length > LIMITS.records) return { error: `타이머 기록은 최대 ${LIMITS.records}건까지 저장할 수 있습니다` };

  const tasks = tasksIn.filter(isObj).map((t) => ({
    id: str(t.id, 20) || 't0',
    title: str(t.title, LIMITS.title),
    type: TYPES.has(t.type) ? t.type : 'assignment',
    deadline: isDate(t.deadline) ? t.deadline : '',
    estimatedHours: numOrNull(t.estimatedHours),
    importance: numOrNull(t.importance),
  }));

  let settings = null;
  if (isObj(raw.settings)) {
    const o = isObj(raw.settings.overrides) ? Object.entries(raw.settings.overrides) : [];
    if (o.length > LIMITS.overrides) return { error: '예외 날짜가 너무 많습니다' };
    settings = {
      today: isDate(raw.settings.today) ? raw.settings.today : '',
      dailyHours: numOrNull(raw.settings.dailyHours) ?? 0,
      overrides: Object.fromEntries(o.filter(([d, h]) => isDate(d) && typeof h === 'number' && Number.isFinite(h))),
    };
  }

  const records = recsIn.filter((r) => isObj(r) && typeof r.start === 'number' && typeof r.end === 'number' && r.end > r.start && isDate(r.date))
    .map((r) => ({ id: str(r.id, 40) || `r${r.start}`, taskTitle: typeof r.taskTitle === 'string' ? r.taskTitle.slice(0, LIMITS.title) : null, start: r.start, end: r.end, date: r.date }));
  const ru = raw.timer?.running;
  const running = isObj(ru) && typeof ru.start === 'number' ? { taskTitle: typeof ru.taskTitle === 'string' ? ru.taskTitle.slice(0, LIMITS.title) : null, start: ru.start } : null;
  return { doc: { tasks, settings, timer: { running, records } } };
}

export const isEmptyDoc = (d) => !d || ((d.tasks?.length ?? 0) === 0 && (d.timer?.records?.length ?? 0) === 0 && !d.timer?.running);

// 비회원 데이터 → 회원 계정 승계(병합). 순수 함수라 테스트로 규칙을 고정한다.
//
//  · 일정: 둘 다 남긴다. 단 "제목(앞뒤 공백·대소문자 무시) + 마감일"이 같으면 같은 일정으로 보고 계정 쪽을 유지(중복 방지)
//          비회원 일정의 번호(t1, t2…)는 계정 번호와 겹치지 않게 뒤로 다시 매긴다
//  · 설정: 계정에 일정이 하나도 없으면(= 막 가입) 비회원 설정을 그대로 쓴다.
//          아니면 계정 설정 유지 + 계정에 없는 예외 날짜만 비회원 쪽에서 추가
//  · 타이머 기록: 합집합. 기록 id(= 시작 시각)가 같으면 같은 기록 → 한 번만
//  · 측정 중인 타이머: 계정에 없을 때만 비회원 것을 가져온다
// 같은 비회원 데이터를 두 번 합쳐도 결과가 같다(멱등) → 네트워크 재시도에도 중복이 생기지 않음
// 제목이 빈 일정(작성 중)은 비교할 근거가 없으므로 서로 다른 일정으로 본다 (Symbol 은 항상 서로 다름)
const key = (t) => (String(t.title ?? '').trim() ? `${String(t.title).trim().toLowerCase()}|${t.deadline ?? ''}` : Symbol('blank'));
const idNum = (id) => Number(String(id).replace(/\D/g, '')) || 0;

export function mergeDocs(account, guest) {
  const a = account ?? { tasks: [], settings: null, timer: { running: null, records: [] } };
  const g = guest ?? { tasks: [], settings: null, timer: { running: null, records: [] } };

  const seen = new Set(a.tasks.map(key));
  let next = Math.max(0, ...a.tasks.map((t) => idNum(t.id)));
  const added = []; let dup = 0;
  for (const t of g.tasks) {
    if (seen.has(key(t))) { dup += 1; continue; }
    seen.add(key(t));
    added.push({ ...t, id: `t${++next}` });
  }

  let settings; let settingsFrom;
  if (a.tasks.length === 0 || !a.settings) { settings = g.settings ?? a.settings; settingsFrom = g.settings ? 'guest' : 'account'; }
  else {
    settings = { ...a.settings, overrides: { ...(g.settings?.overrides ?? {}), ...(a.settings.overrides ?? {}) } };
    settingsFrom = 'account';
  }

  const ids = new Set(a.timer.records.map((r) => r.id));
  const newRecs = g.timer.records.filter((r) => !ids.has(r.id));
  const records = [...a.timer.records, ...newRecs].sort((x, y) => x.start - y.start);

  return {
    doc: { tasks: [...a.tasks, ...added], settings, timer: { running: a.timer.running ?? g.timer.running ?? null, records } },
    report: { addedTasks: added.length, duplicateTasks: dup, addedRecords: newRecs.length, settingsFrom },
  };
}

// 화면 전체 상태와 데이터 흐름만 담당. 판정 로직은 하나도 없다 (전부 서버 validator).
//   ⓪ 캘린더 날짜 클릭 → DayDialog 에서 일정 추가·수정 (1단계)
//   ① 문장 → /api/parse → 일정 "추가" (+경고)
//   ② 일정·설정 수정 → /api/check (AI 없음, 0.3초 디바운스) → 입력 오류·사전 검사 즉시 표시
//   ③④ 생성 버튼 → /api/plan → 메인 캘린더에 계획·위반 겹쳐 보기, 하단 상태 바, 시도별 로그 (2단계)
//   ⑤ 순공부 타이머(브라우저 저장) → "실제 공부 반영해 다시 계획" = 입력만 바꾼 같은 /api/plan (3단계)
//   ⑥ 계정: 비회원은 이 브라우저(localStorage)에, 회원은 서버(/api/data)에 { 일정·설정·타이머 }를 자동 저장
//      회원가입 = 비회원 데이터를 서버로 보내 계정에 승계(병합) → 이 브라우저의 비회원 사본은 비움
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, account as accountApi } from './api/client.js';
import TaskInput from './components/TaskInput.jsx';
import TaskTable, { PreCheck } from './components/TaskTable.jsx';
import MonthCalendar from './components/MonthCalendar.jsx';
import DayDialog from './components/DayDialog.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import AiPlanPanel from './components/AiPlanPanel.jsx';
import StatusBanner from './components/StatusBanner.jsx';
import ValidationLog from './components/ValidationLog.jsx';
import VerifyBar from './components/VerifyBar.jsx';
import StudyTimer from './components/StudyTimer.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import ReplanDialog from './components/ReplanDialog.jsx';
import AccountButton from './components/AccountButton.jsx';
import AccountDialog from './components/AccountDialog.jsx';
import Toast from './components/Toast.jsx';
import StartGuide from './components/StartGuide.jsx';
import { loadHidden, saveHidden } from './lib/guide.js';
import { scheduleSave } from './lib/autosave.js';
import * as T from './lib/timer.js';
import * as G from './lib/guest.js';
import { ymOf, fmtW } from './lib/date.js';
import sampleText from '../../data/demo-input.txt?raw';
import demoTasks from '../../data/demo-tasks.json';
import demoInfeasible from '../../data/demo-infeasible.json';

const strip = ({ _comment, ...rest }) => rest;

export default function App() {
  // 처음엔 이 브라우저의 비회원 데이터로 시작. 저장된 '오늘'이 지난 날짜면 실제 날짜로 맞춘다
  const [boot] = useState(() => { const g = G.loadGuest(G.defaultSettings()); const r = G.rollToday(g.settings); return { ...g, settings: r.settings, rolled: r.rolled && g.tasks.length > 0 }; });
  const [text, setText] = useState('');
  const [tasks, setTasks] = useState(boot.tasks);
  const [settings, setSettings] = useState(boot.settings);
  const [parse, setParse] = useState(null);
  const [warnCells, setWarnCells] = useState(new Map());
  const [check, setCheck] = useState(null);
  const [result, setResult] = useState(null);
  const [stale, setStale] = useState(false);
  const [selected, setSelected] = useState(null);   // 로그에서 고른 시도 'plan.1'
  const [calView, setCalView] = useState('ai');     // 'ai' | 'edf'
  const [options, setOptions] = useState({ promptVersion: 'v4', validate: true, scenario: '' });
  const [busy, setBusy] = useState(null);           // 'parse' | 'plan' | null
  const [health, setHealth] = useState(null);
  const [month, setMonth] = useState(ymOf(boot.settings.today));
  const [pick, setPick] = useState(null);
  const [showNl, setShowNl] = useState(false);
  const [timer, setTimer] = useState(boot.timer);          // { running, records }
  const [account, setAccount] = useState({ status: 'loading', user: null });   // 'loading' | 'guest' | 'member'
  const [save, setSave] = useState('idle');                // 회원 자동 저장 상태: idle | saving | saved | error
  const [acctDialog, setAcctDialog] = useState(null);      // 'login' | 'signup' | 'manage'
  const [acctBusy, setAcctBusy] = useState(false);
  const [acctError, setAcctError] = useState('');
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);
  const skipSave = useRef(true);                           // 막 불러온 직후 한 번은 저장하지 않음 (불러온 걸 되쓰지 않게)
  const epoch = useRef(0);                                 // 계정이 바뀔 때마다 +1 → 이전 계정의 늦게 도착한 저장 응답은 무시
  const saveChain = useRef(Promise.resolve());             // 저장 요청을 한 줄로 세움 → 오래된 저장이 새 저장을 덮어쓰지 못함
  const saveSeq = useRef(0);                               // 마지막 변경의 저장이 끝났을 때만 '저장됨'
  const urgentSave = useRef(false);                        // 타이머 시작·정지처럼 잃으면 안 되는 변경 → 묶지 않고 바로 저장
  const pendingDoc = useRef(null);                         // 아직 서버로 출발하지 않은 변경 (페이지를 닫을 때 마지막으로 보냄)
  const [guideHidden, setGuideHidden] = useState(loadHidden);
  const [detailOpen, setDetailOpen] = useState(false);     // 검증 상세는 기본으로 접어 둠 (점진적 공개)
  const scrollDetail = useRef(false);
  const [timerNotice, setTimerNotice] = useState('');
  const [replanOpen, setReplanOpen] = useState(false);
  const abortRef = useRef(null);
  const detailRef = useRef(null);

  useEffect(() => { api.health().then(setHealth); }, []);

  // ── 계정 · 저장 ─────────────────────────────────────────
  // 불러온 데이터로 화면 전체를 바꾼다 (로그인·로그아웃·탈퇴 때). 이전 계획 결과는 다른 데이터의 것이므로 지운다
  // 돌려주는 값: '오늘'을 실제 날짜로 맞췄는지 (알림 문구에 덧붙임)
  function hydrate(doc) {
    skipSave.current = true;
    epoch.current += 1;
    setToast(null);                                       // 이전 계정의 "되돌리기" 가 새 데이터에 끼어들지 않게
    const { settings: st, rolled } = G.rollToday(doc.settings ?? G.defaultSettings());
    setTasks(doc.tasks ?? []); setSettings(st); setTimer(T.sanitize(doc.timer)); setMonth(ymOf(st.today));
    setParse(null); setWarnCells(new Map()); setPick(null); resetResult();
    return rolled && (doc.tasks?.length ?? 0) > 0;
  }
  const rolledNote = (rolled) => (rolled ? ` · 앱의 '오늘'을 실제 날짜(${fmtW(T.localDate(Date.now()))})로 맞췄습니다` : '');
  function becomeMember(user, doc) { const rolled = hydrate(doc); setAccount({ status: 'member', user }); setSave('saved'); setAcctDialog(null); return rolled; }
  function becomeGuest(message) {
    const rolled = hydrate(G.loadGuest(G.defaultSettings())); setAccount({ status: 'guest', user: null }); setSave('idle'); setAcctDialog(null);
    if (message) setToast({ text: message + rolledNote(rolled) });
  }
  // 저장 요청은 앞의 것이 끝난 뒤에 보낸다
  const enqueueSave = (doc) => (saveChain.current = saveChain.current.then(() => accountApi.save(doc), () => accountApi.save(doc)));

  // 첫 접속: 로그인 쿠키가 살아 있으면 회원 데이터, 아니면 비회원으로 바로 시작
  useEffect(() => {
    (async () => {
      const me = await accountApi.me();
      if (me.ok && me.body.user) {
        const d = await accountApi.load();
        if (d.ok) {
          if (becomeMember(me.body.user, d.body.data)) setToast({ text: rolledNote(true).slice(3) });
          return;
        }
      }
      setAccount({ status: 'guest', user: null });
      if (me.http === 0) setToast({ text: '서버에 연결되지 않아 비회원(이 브라우저 저장)으로 시작합니다', tone: 'warn' });
      else if (boot.rolled) setToast({ text: `${rolledNote(true).slice(3)}. 지난 마감은 목록에서 정리하세요` });
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 자동 저장: 비회원 → localStorage 즉시, 회원 → 서버에 PUT /api/data (타이머 변경 0ms 즉시 · 일정 편집 0.6초 묶음)
  useEffect(() => {
    if (account.status === 'loading') return undefined;
    if (skipSave.current) { skipSave.current = false; return undefined; }
    if (account.status === 'guest') { urgentSave.current = false; G.saveGuest({ tasks, settings }); T.save(timer); return undefined; }   // 비회원은 언제나 즉시 저장
    const my = epoch.current; const n = ++saveSeq.current;
    setSave('saving');
    const doc = G.toDoc(tasks, settings, timer);
    // 타이머 변경은 바로(0ms), 일정 편집은 0.6초 묶음. 계산한 delay 가 그대로 setTimeout 에 들어간다 (lib/autosave.js)
    //   예전: delay 를 계산하고도 setTimeout(…, 600) 고정 → 타이머 시작·정지도 0.6초 늦게 저장되던 버그 (멘토 피드백)
    const urgent = urgentSave.current;
    urgentSave.current = false;
    pendingDoc.current = doc;
    const { cancel } = scheduleSave({ urgent, run: async () => {
      pendingDoc.current = null;
      const r = await enqueueSave(doc);
      if (my !== epoch.current) return;                    // 그 사이 로그아웃·탈퇴·다른 계정 → 이 응답은 버림
      if (r.ok) { if (n === saveSeq.current) setSave('saved'); }
      else if (r.http === 401) becomeGuest('로그인이 만료되었습니다. 다시 로그인하면 서버에 저장된 데이터를 불러옵니다');
      else setSave('error');
    } });
    return cancel;
  }, [tasks, settings, timer, account.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // 탭을 닫거나 다른 앱으로 넘어갈 때, 아직 출발 못 한 변경을 마지막으로 보낸다 (회원만. 비회원은 이미 localStorage 에 즉시 저장)
  useEffect(() => {
    if (account.status !== 'member') return undefined;
    const flush = () => { if (pendingDoc.current) { accountApi.saveOnExit(pendingDoc.current); pendingDoc.current = null; } };
    const onVis = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onVis); };
  }, [account.status]);

  // "검증 상세 보기": 펼친 다음 그 자리로 스크롤
  const openDetail = () => { scrollDetail.current = true; setDetailOpen(true); };
  useEffect(() => {
    if (detailOpen && scrollDetail.current) { scrollDetail.current = false; detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }, [detailOpen]);

  async function withAccount(fn) {
    setAcctBusy(true); setAcctError('');
    try { return await fn(); } finally { setAcctBusy(false); }
  }
  const signup = (email, pw) => withAccount(async () => {
    const r = await accountApi.signup(email, pw, G.toDoc(tasks, settings, timer));
    if (!r.ok) return setAcctError(r.body.message);
    G.clearGuest();                                          // 서버로 옮겼으므로 이 브라우저의 비회원 사본은 비움
    becomeMember(r.body.user, r.body.data);
    const m = r.body.merge;
    setToast({ tone: 'ok', text: `가입 완료 · 비회원 일정 ${m.addedTasks}개, 타이머 기록 ${m.addedRecords}건을 계정으로 옮겼습니다` });
  });
  const login = (email, pw, mergeGuest) => withAccount(async () => {
    const guest = G.loadGuest(G.defaultSettings());
    const r = await accountApi.login(email, pw, mergeGuest ? G.toDoc(guest.tasks, guest.settings, guest.timer) : undefined, mergeGuest);
    if (!r.ok) return setAcctError(r.body.message);
    if (mergeGuest) G.clearGuest();
    const rolled = becomeMember(r.body.user, r.body.data);
    const m = r.body.merge;
    setToast({ tone: 'ok', text: (m ? `로그인 · 비회원 일정 ${m.addedTasks}개(중복 ${m.duplicateTasks}개 제외), 기록 ${m.addedRecords}건을 합쳤습니다` : '로그인했습니다 · 계정 데이터를 불러왔습니다') + rolledNote(rolled) });
  });
  const logout = () => withAccount(async () => {
    await enqueueSave(G.toDoc(tasks, settings, timer));      // 0.6초 안에 고친 것까지, 앞선 저장 뒤에 저장하고 나간다
    await accountApi.logout();
    becomeGuest('로그아웃했습니다 · 계정 데이터는 서버에 남아 있습니다');
  });
  const deleteAccount = (pw) => withAccount(async () => {
    const r = await accountApi.remove(pw);
    if (!r.ok) return setAcctError(r.body.message);
    const x = r.body.removed;
    becomeGuest(`계정과 데이터(일정 ${x.tasks}개 · 기록 ${x.records}건)를 삭제했습니다. 비회원 상태입니다`);
  });

  // 삭제는 한 곳에서: 바로 지우고 6초 동안 "되돌리기" (확인 창 대신 iOS 식 되돌리기)
  const deleteTask = (id) => {
    const i = tasks.findIndex((t) => t.id === id);
    if (i < 0) return;
    const t = tasks[i];
    editTasks(tasks.filter((x) => x.id !== id));
    setToast({ text: `'${t.title || '(제목 없음)'}' 삭제됨`,
      action: { label: '되돌리기', run: () => setTasks((cur) => (cur.some((x) => x.id === t.id) ? cur : [...cur.slice(0, i), t, ...cur.slice(i)])) } });
  };

  const timerStart = (task) => { urgentSave.current = true; setTimerNotice(''); setTimer((s) => T.start(s, task, Date.now())); };
  const timerStop = () => {
    const { state, dropped } = T.stop(timer, Date.now());
    urgentSave.current = true;
    setTimer(state);
    setTimerNotice(dropped ? '1분 미만이라 기록하지 않았습니다.' : '');
  };
  const timerCancel = () => { urgentSave.current = true; setTimer((s) => ({ ...s, running: null })); setTimerNotice('측정을 취소했습니다 (기록 없음).'); };

  // 일정이나 설정이 바뀔 때마다 AI 없이 사전 검사
  const seq = useRef(0);
  useEffect(() => {
    if (tasks.length === 0) { setCheck(null); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      const { body } = await api.check(tasks, settings);
      if (my === seq.current) setCheck(body);
    }, 300);
    return () => clearTimeout(t);
  }, [tasks, settings]);

  const editTasks = (next) => { setTasks(next); if (result) setStale(true); };
  const editSettings = (next) => { setSettings(next); if (result) setStale(true); };
  const clearCellWarning = (id, key) => setWarnCells((m) => { const n = new Map(m); n.delete(`${id}.${key}`); return n; });
  const resetResult = () => { setResult(null); setSelected(null); setStale(false); setCalView('ai'); };

  async function doParse() {
    setBusy('parse');
    const { body } = await api.parse(text, settings.today, { scenario: options.scenario });
    setBusy(null);
    setParse(body);
    if (body.status === 'OK') {
      // 캘린더에서 이미 넣은 일정은 지우지 않고, 문장에서 찾은 일정을 "추가"한다 (번호는 겹치지 않게 다시 매김)
      const base = Math.max(0, ...tasks.map((t) => Number(t.id.replace(/\D/g, '')) || 0));
      const idMap = new Map(body.tasks.map((t, i) => [t.id, `t${base + i + 1}`]));
      setTasks([...tasks, ...body.tasks.map((t) => ({ ...t, id: idMap.get(t.id) }))]);
      setWarnCells((m) => new Map([...m, ...body.warnings.filter((w) => w.taskId)
        .map((w) => [`${idMap.get(w.taskId)}.${w.field}`, w.message])]));
      setParse({ ...body, added: body.tasks.length, kept: tasks.length,
        warnings: body.warnings.map((w) => (w.taskId ? { ...w, taskId: idMap.get(w.taskId) } : w)) });
      resetResult();
    }
  }

  function loadDemo(which) {
    const d = strip(which === 'demo' ? demoTasks : demoInfeasible);
    setTasks(d.tasks); setSettings(d.settings); setMonth(ymOf(d.settings.today));
    setParse(null); setWarnCells(new Map()); resetResult();
  }

  // 재계획(replan)도 같은 함수: tasks·settings 만 "남은 시간" 기준으로 바뀐 입력을 보낸다
  async function doPlan(re = null) {
    setBusy('plan');
    setSelected(null);
    setCalView('ai');
    const ctrl = new AbortController();  // 늦으면 취소하고 replay 로 바꿔 다시 생성
    abortRef.current = ctrl;
    const { body } = await api.plan(re?.tasks ?? tasks, re?.settings ?? settings, options, ctrl.signal);
    abortRef.current = null;
    setBusy(null);
    if (body.status === 'CANCELLED') return;
    setResult(re ? { ...body, replan: re.replan } : body);
    setStale(false);
  }

  // 메인 캘린더에 겹쳐 볼 계획: 로그에서 고른 시도 > EDF 대안(눌렀을 때) > 최종 결과
  const overlay = useMemo(() => {
    if (!result || busy === 'plan') return null;
    const before = (stale ? '[일정이 바뀌기 전 계획] ' : '')
      + (result.replan ? `[재계획 · 실제 공부 반영${result.replan.edited ? ' · 직접 수정 포함' : ''}] ` : '');
    if (selected) {
      const a = result.attempts.find((x) => `${x.stage}.${x.attempt}` === selected);
      if (a?.value) {
        return { plan: a.value, violations: a.violations, kind: 'attempt', tone: a.ok ? 'ok' : 'bad',
          label: `${before}계획 ${a.attempt}차 시도 보기 · ${a.ok ? '통과' : `위반 ${a.violations.length}건`} (로그에서 다시 누르면 최종 결과로)` };
      }
    }
    if (calView === 'edf' && result.alternative) {
      return { plan: result.alternative.plan, violations: [], kind: 'edf', tone: 'alt',
        label: `${before}참고용 EDF 대안 · AI가 만든 계획이 아닙니다 (마감 빠른 순 기계적 배정, 중요도·복습 시점 미고려)` };
    }
    if (result.status === 'PASSED') {
      return { plan: result.plan, violations: [], kind: 'ai', tone: 'ok', label: `${before}검증 통과 AI 학습 계획 · ${result.bestAttempt}차 시도` };
    }
    if (result.status === 'FAILED_MAX_RETRIES' && result.plan) {
      return { plan: result.plan, violations: result.remainingViolations, kind: 'ai', tone: 'bad',
        label: `${before}최소 위반 AI 계획 · 위반 ${result.remainingViolations.length}건 남음 — 그대로 따르지 마세요` };
    }
    return null;
  }, [result, selected, calView, stale, busy]);

  const views = result?.alternative && !selected
    ? [{ id: 'ai', label: 'AI 계획', active: calView === 'ai' }, { id: 'edf', label: 'EDF 대안 (참고)', active: calView === 'edf' }]
    : null;

  const canRun = tasks.length > 0 && check?.status !== 'INVALID_INPUT' && check?.status !== 'NETWORK_ERROR';
  const inputErrors = useMemo(() => new Map((check?.status === 'INVALID_INPUT' ? check.errors : [])
    .map((e) => [e.field.match(/^tasks\[(\d+)\]\.(\w+)/), e.message]).filter(([m]) => m).map(([m, msg]) => [`${m[1]}.${m[2]}`, msg])), [check]);
  const warnIds = useMemo(() => new Set([...warnCells.keys()].map((k) => k.split('.')[0])), [warnCells]);
  const realToday = T.localDate(Date.now());
  const byTitle = useMemo(() => T.hoursByTitle(timer.records), [timer.records]);
  const todayPlanned = result?.status === 'PASSED' && !stale
    ? (result.plan.days.find((d) => d.date === settings.today)?.sessions ?? []).reduce((s, x) => s + x.hours, 0) : null;

  return (
    <div className="app">
      <header className="top2">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <h1>StudyPlan</h1>
            <p className="principle">나의 AI 학습 매니저 · AI가 계획하고, 코드가 검사합니다</p>
          </div>
        </div>
        <div className="row gap top-actions">
          <ThemeToggle />
          <AccountButton account={account} save={save} onOpen={(m) => { setAcctError(''); setAcctDialog(m); }} />
          <span className="today-chip" title="앱 기준 '오늘' (목록 보기에서 바꿀 수 있음)">오늘 {fmtW(settings.today)}</span>
          <button className={`btn ${showNl ? 'primary' : ''}`} onClick={() => setShowNl((v) => !v)}>문장으로 입력 (AI)</button>
          <button className="btn ghost" onClick={() => loadDemo('demo')} title="AI 없이 확정된 데모 과제 5개 (replay 시연용)">데모 과제</button>
          <button className="btn ghost" onClick={() => loadDemo('infeasible')} title="사전 검사에서 걸리는 사례">불가능 사례</button>
        </div>
      </header>

      <SummaryCards tasks={tasks} settings={settings} todayPlanned={todayPlanned} replan={!!result?.replan}
        studied={T.hoursOnDate(timer.records, realToday)} studiedDate={realToday} running={!!timer.running} />

      {!guideHidden && account.status !== 'loading' && (
        <StartGuide taskCount={tasks.length} result={stale ? null : result} timer={timer} canRun={canRun} busy={busy === 'plan'}
          onAddToday={() => { setMonth(ymOf(settings.today)); setPick(settings.today); }} onSentence={() => setShowNl(true)}
          onDemo={() => loadDemo('demo')} onGenerate={() => doPlan()}
          onTimer={() => document.querySelector('.timer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          onHide={() => { saveHidden(true); setGuideHidden(true); }} />
      )}

      {showNl && (
        <TaskInput text={text} onText={setText} onParse={doParse} onSample={() => setText(sampleText)}
          busy={busy === 'parse'} parse={parse} />
      )}

      <MonthCalendar month={month} onMonth={setMonth} tasks={tasks} settings={settings} onPick={setPick} warnIds={warnIds}
        overlay={overlay} views={views} onView={setCalView} />

      {guideHidden && (
        <div className="guide-reopen">
          <button className="btn link small" onClick={() => { saveHidden(false); setGuideHidden(false); }}>사용 순서 다시 보기 (① 일정 → ② AI 계획 → ③ 타이머)</button>
        </div>
      )}
      {tasks.length > 0 && <div className="precheck-strip"><PreCheck check={check} compact /></div>}

      <details className="list-details">
        <summary>목록으로 보기 · 기본 공부 시간·예외 날짜 설정 ({tasks.length}개)</summary>
        <TaskTable tasks={tasks} settings={settings} onTasks={editTasks} onSettings={editSettings} onDelete={deleteTask}
          check={check} cellWarnings={warnCells} onCellEdit={clearCellWarning} hidePreCheck />
      </details>

      <div className="grid-bottom2">
        <AiPlanPanel result={result} stale={stale} tasks={tasks} settings={settings} options={options} onOptions={setOptions}
          health={health} onRun={() => doPlan()} busy={busy === 'plan'} canRun={canRun} hasTasks={tasks.length > 0} />
        <StudyTimer tasks={tasks} timer={timer} notice={timerNotice} onStart={timerStart} onStop={timerStop} onCancel={timerCancel}
          onRemove={(id) => { urgentSave.current = true; setTimer((s) => T.remove(s, id)); }} onClear={() => { urgentSave.current = true; setTimer((s) => ({ ...s, records: [] })); }}
          appToday={settings.today} planToday={todayPlanned} onReplan={() => setReplanOpen(true)}
          canReplan={canRun && busy !== 'plan'} savedTo={account.status === 'member' ? '계정' : '브라우저'} />
      </div>

      {/* 검증 상세: 메인 화면에는 접힌 한 줄만. 결과 요약은 아래 상태 바가 맡는다 (멘토 피드백 4, 점진적 공개) */}
      <section className={`detail-col full ${detailOpen ? 'open' : 'closed'}`} ref={detailRef} id="verify-detail">
        <button className="detail-toggle" onClick={() => setDetailOpen((v) => !v)} aria-expanded={detailOpen} aria-controls="verify-detail-body">
          <span className="detail-chev" aria-hidden="true">{detailOpen ? '▾' : '▸'}</span>
          <b>검증 상세</b>
          <span className="muted">시도별 판정 로그 · 위반 내용 · 결과 설명{result ? ` · 시도 ${result.attempts?.length ?? 0}회` : ''}</span>
        </button>
        {detailOpen && (
          <div id="verify-detail-body" className="detail-body">
            {busy !== 'plan' && <StatusBanner result={result} stale={stale} />}
            <ValidationLog result={busy === 'plan' ? null : result} selected={selected} promptVersion={options.promptVersion} tasks={tasks}
              onSelect={(k) => { setSelected((s) => (s === k ? null : k)); setCalView('ai'); }} />
          </div>
        )}
      </section>

      <VerifyBar result={result} stale={stale} busy={busy === 'plan'} onCancel={() => abortRef.current?.abort()}
        onDetail={() => (detailOpen ? setDetailOpen(false) : openDetail())} detailOpen={detailOpen}
        view={calView} onView={(v) => { setSelected(null); setCalView(v); }}
        onRegenerate={() => doPlan()} canRegenerate={canRun && busy !== 'plan'} />

      {replanOpen && (
        <ReplanDialog tasks={tasks} settings={settings} byTitle={byTitle}
          todayStudied={T.hoursOnDate(timer.records, settings.today)}
          onRun={(re) => { setReplanOpen(false); doPlan(re); }} onClose={() => setReplanOpen(false)} />
      )}

      {pick && (
        <DayDialog key={pick} date={pick} onDelete={deleteTask} onJump={(d) => { setPick(d); setMonth(ymOf(d)); }} tasks={tasks} settings={settings} onTasks={editTasks} onSettings={editSettings}
          onCellEdit={clearCellWarning} warnCells={warnCells} errors={inputErrors} overlay={overlay} onClose={() => setPick(null)} />
      )}
      {acctDialog && (
        <AccountDialog mode={acctDialog} user={account.user} guest={G.loadGuest(G.defaultSettings())} busy={acctBusy} error={acctError}
          onSignup={signup} onLogin={login} onLogout={logout} onDelete={deleteAccount} onClose={() => setAcctDialog(null)} />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

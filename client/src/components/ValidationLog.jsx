// 시도별 검증 로그 (2단계: 실행 옵션은 RunControls 로 분리, 여기는 기록만)
// 로그의 계획 시도를 누르면 메인 캘린더가 그 시도의 계획과 위반을 보여 준다 → "1차는 이렇게 틀렸고, 2차에 고쳐졌다"
// 재요청 화살표 아래에 "무엇이 어디로 옮겨졌나"를 한 줄로 (멘토 피드백: '2차 통과'만으로는 무엇이 고쳐졌는지 안 보임)
//   예: HCI 최종 보고서 2h · 11/29(일) → 11/28(토) · 이유: [R3 하루 초과] 11/29(일) 배정 2시간 > 가용 0시간
//   첫 줄(위반 날짜에서 빠져나온 이동)만 보이고, 나머지는 "다른 변경 n건"을 눌러야 펼쳐진다 (보고서·시연 영상에서는 이 1건만 보여 준다)
import { RULE_LABEL } from '../lib/ui.js';
import { planMoves } from '../lib/plan.js';
import { fmtW } from '../lib/date.js';
import Icon from './Icon.jsx';

function MoveLine({ m, title }) {
  const where = m.from && m.to ? <><b>{fmtW(m.from)}</b> → <b>{fmtW(m.to)}</b></>
    : m.from ? <><b>{fmtW(m.from)}</b>에서 뺌</> : <><b>{fmtW(m.to)}</b>에 추가</>;
  return (
    <>
      <span className="move-task">{title(m.taskId)} {m.hours}h</span> · {where}
      {m.reasons.length > 0 && <span className="move-why"> · 이유: [{RULE_LABEL[m.reasons[0].rule] ?? m.reasons[0].rule}] {m.reasons[0].message}</span>}
    </>
  );
}

function Moves({ prev, next, title }) {
  if (!prev?.value || !next?.value) return null;
  const moves = planMoves(prev.value, next.value, prev.violations);
  if (!moves.length) return null;
  const [head, ...rest] = moves;
  return (
    <div className="moves" data-testid="plan-moves">
      <div className="move-head">바뀐 곳</div>
      <div className="move"><MoveLine m={head} title={title} /></div>
      {rest.length > 0 && (
        <details className="move-more">
          <summary>다른 변경 {rest.length}건</summary>
          <ul>{rest.map((m, i) => <li key={i} className="move"><MoveLine m={m} title={title} /></li>)}</ul>
        </details>
      )}
    </div>
  );
}

export default function ValidationLog({ result, selected, onSelect, promptVersion, tasks = [] }) {
  const attempts = result?.attempts ?? [];
  const feedback = (result?.promptVersion ?? promptVersion) === 'v4';
  const names = new Map(tasks.map((t) => [t.id, t.title || t.id]));
  const title = (id) => names.get(id) ?? id;

  return (
    <section className="card log-card">
      <header className="card-head">
        <h2><span className="h-ico navy"><Icon name="shield" /></span>생성 · 검증 로그</h2>
        <span className="hint">시도를 누르면 캘린더에 그 시도가 표시됩니다</span>
      </header>
      {!result && <div className="muted small log-empty">아직 생성한 계획이 없습니다.</div>}

      {attempts.length === 0 && result && (
        <div className="muted small log-empty">
          {result.status === 'INFEASIBLE' || result.status === 'INVALID_INPUT' ? 'AI를 호출하지 않았습니다 (코드가 먼저 판정)' : '시도 기록 없음'}
        </div>
      )}

      <ol className="attempts">
        {attempts.map((a, i) => {
          const key = `${a.stage}.${a.attempt}`;
          const next = attempts[i + 1];
          const isPlan = a.stage === 'plan';
          return (
            <li key={key}>
              <button
                className={`attempt ${a.ok ? 'ok' : 'bad'} ${selected === key ? 'sel' : ''}`}
                onClick={() => isPlan && a.value && onSelect(key)}
                disabled={!isPlan || !a.value}
                title={isPlan && a.value ? '눌러서 이 시도의 계획 보기' : ''}
              >
                <div className="attempt-head">
                  <span>{a.stage === 'plan' ? '계획' : '우선순위'} {a.attempt}차</span>
                  <span className="verdict">{a.ok ? '통과' : a.parsed ? `위반 ${a.violations.length}건` : '읽을 수 없음'}</span>
                </div>
                <div className="attempt-meta">
                  {Object.entries(a.counts ?? {}).map(([r, n]) => <span key={r} className="rule">{RULE_LABEL[r]} {n}</span>)}
                  {a.warnings?.map((w) => <span key={w} className="rule warn">{w}</span>)}
                </div>
                {!a.ok && (
                  <ul className="viol-list">
                    {a.violations.slice(0, 3).map((x, j) => <li key={j}>{x.message}</li>)}
                    {a.violations.length > 3 && <li className="muted">… 외 {a.violations.length - 3}건</li>}
                  </ul>
                )}
                <div className="attempt-foot"><code>run {a.runId}</code> · {a.source} · {a.latencyMs}ms</div>
              </button>
              {next && next.stage === a.stage && (
                <div className="arrow">↓ {feedback ? '위반 내용을 담아 재요청' : '같은 프롬프트로 다시 생성'}</div>
              )}
              {next && next.stage === a.stage && isPlan && <Moves prev={a} next={next} title={title} />}
              {next && next.stage !== a.stage && <div className="arrow">↓ 우선순위 확정 → 계획 생성</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

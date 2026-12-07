// ① 자연어 일정 입력 → POST /api/parse. 결과 표는 TaskTable 이 그린다.
// AI가 뽑은 값은 "초안"일 뿐이고, 파싱 경고를 여기서 먼저 보여 준다.
export default function TaskInput({ text, onText, onParse, onSample, onLoadDemo, busy, parse }) {
  return (
    <section className="card">
      <header className="card-head">
        <h2><span className="step">1</span>일정 입력</h2>
        <span className="hint">자연어로 적으면 AI가 표로 정리합니다</span>
      </header>

      <textarea
        className="input-text"
        value={text}
        onChange={(e) => onText(e.target.value)}
        placeholder="예) 이번 주 토요일까지 알고리즘 과제 3, 6시간 정도. 모레 DB 퀴즈…"
        rows={7}
      />

      <div className="row gap">
        <button className="btn primary" onClick={onParse} disabled={busy || !text.trim()}>
          {busy ? 'AI가 정리하는 중…' : 'AI로 표 만들기'}
        </button>
        <button className="btn" onClick={onSample} disabled={busy}>샘플 문장</button>
        <span className="spacer" />
        {onLoadDemo && <><button className="btn ghost" onClick={() => onLoadDemo('demo')} disabled={busy} title="AI 없이 확정된 데모 과제 5개">데모 과제</button>
        <button className="btn ghost" onClick={() => onLoadDemo('infeasible')} disabled={busy} title="사전 검사에서 걸리는 사례">불가능 사례</button></>}
      </div>

      {parse && <ParseResult parse={parse} />}
    </section>
  );
}

function ParseResult({ parse }) {
  if (parse.status !== 'OK') {
    return (
      <div className="notice bad">
        <strong>{parse.status}</strong> {parse.message ?? parse.errors?.map((e) => e.message).join(', ')}
        {parse.runId && <code className="run">run {parse.runId}</code>}
      </div>
    );
  }
  const own = parse.warnings.filter((w) => w.taskId);
  const format = parse.warnings.filter((w) => !w.taskId);
  return (
    <div className={`notice ${own.length ? 'warn' : 'ok'}`}>
      <div>
        AI가 과제 <strong>{parse.tasks.length}개</strong>를 찾아 캘린더에 추가했습니다{parse.kept ? ` (기존 ${parse.kept}개 유지)` : ''}.
        {own.length ? ` 확인이 필요한 칸 ${own.length}개 (표에 노란색으로 표시)` : ' 경고 없음'}
        <code className="run">run {parse.runId}</code>
      </div>
      {(own.length > 0 || format.length > 0) && (
        <ul className="warn-list">
          {format.map((w, i) => <li key={`f${i}`}><span className="tag">형식</span>{w.message}</li>)}
          {own.map((w, i) => <li key={i}><span className="tag">{w.taskId}</span>{w.message}</li>)}
        </ul>
      )}
    </div>
  );
}

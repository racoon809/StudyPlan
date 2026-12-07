// 생성 옵션 (프롬프트 버전 · 검증 재요청 · 실행 모드). 일반 사용자에게는 접어 두고, 실험·시연 때 연다.
// 2단계에서 ValidationLog 안에 있던 것을 그대로 꺼내 왔다 (동작은 같음).
import { VERSIONS, SCENARIOS } from '../lib/ui.js';

export default function RunControls({ options, onOptions, health }) {
  const v = VERSIONS.find((x) => x.id === options.promptVersion);
  return (
    <div className="controls">
      <label>프롬프트
        <select value={options.promptVersion} onChange={(e) => onOptions({ ...options, promptVersion: e.target.value })}>
          {VERSIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
      <div className="muted small">{v?.desc}</div>
      <label className="toggle">
        <input type="checkbox" checked={options.validate} onChange={(e) => onOptions({ ...options, validate: e.target.checked })} />
        검증 후 재요청 {options.validate ? '켬 (계획 최대 3회)' : '끔 (1회 생성, 판정만 기록)'}
      </label>
      <label>실행 모드
        <select value={options.scenario} onChange={(e) => onOptions({ ...options, scenario: e.target.value })}>
          {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      {health && <div className="muted small">서버 LLM_MODE = <b>{health.mode}</b> · {health.model}</div>}
      {options.scenario === 'replay' && (
        <div className="notice amber small">앞서 실제 호출로 저장한 응답을 재생합니다. 결과를 보여 줄 때 "저장된 응답"이라고 밝히세요. 저장할 때와 입력이 같아야 재생됩니다 ("데모 과제" 먼저).</div>
      )}
      {((options.scenario && options.scenario !== 'replay') || (!options.scenario && health?.mode === 'mock')) && (
        <div className="muted small">mock 응답은 데모 과제(t1~t5) 기준으로 고정된 답입니다. 다른 과제를 넣으면 위반이 나는 것이 정상입니다.</div>
      )}
    </div>
  );
}

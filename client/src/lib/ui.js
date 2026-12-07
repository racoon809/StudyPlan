// 과제 색, 규칙 이름, 상태 설명 등 화면 공통 상수
const PALETTE = ['#2f6fd6', '#d9822b', '#2e9e6b', '#9b59b6', '#c0392b', '#16a2b8', '#7f8c3a', '#b5651d'];
export const taskColor = (tasks, id) => {
  const i = tasks.findIndex((t) => t.id === id);
  return i < 0 ? '#8a8f98' : PALETTE[i % PALETTE.length];
};

export const RULE_LABEL = {
  R1_SCHEMA: 'R1 형식',
  R2_AFTER_DEADLINE: 'R2 마감 이후',
  R3_DAILY_OVER: 'R3 하루 초과',
  R4_HOURS_MISMATCH: 'R4 합계 불일치',
  R5_OUT_OF_RANGE: 'R5 범위 밖',
};

export const VERSIONS = [
  { id: 'v1', label: 'v1 기준선', desc: '자연어 요청만. JSON 모드·스키마·규칙 없음' },
  { id: 'v2', label: 'v2 +스키마', desc: '출력 형식 지정 + JSON 모드 + 예외 날짜 전달' },
  { id: 'v3', label: 'v3 +규칙·날짜표', desc: '규칙 명시 + 코드가 계산한 날짜·요일·가용 시간' },
  { id: 'v4', label: 'v4 +위반 피드백', desc: 'v3 + 재요청 때 검증기 위반 내용 전달' },
];

export const SCENARIOS = [
  { id: '', label: '서버 설정 (.env)' },
  { id: 'replay', label: '저장된 응답 재생 (replay)' },
  { id: 'default', label: 'mock: 한 번에 통과' },
  { id: 'retry-pass', label: 'mock: 1차 위반 → 2차 통과' },
  { id: 'always-fail', label: 'mock: 3회 모두 실패' },
  { id: 'broken-json', label: 'mock: 읽을 수 없는 응답' },
  { id: 'priority-fail', label: 'mock: 우선순위 실패' },
  { id: 'llm-error', label: 'mock: 호출 실패(429)' },
];

export const TYPE_LABEL = { assignment: '과제', exam: '시험', project: '발표·프로젝트' };

// 월간 캘린더 뱃지 색 (멘토 예시: 과제 파랑 · 시험 빨강 · 발표 주황 · AI 계획 초록)
// 실제 색은 styles.css 의 변수 → 라이트/다크에서 각각 대비가 맞는 색으로 바뀐다
export const TYPE_STYLE = {
  assignment: { color: 'var(--t-assignment)', background: 'var(--t-assignment-bg)' },
  exam: { color: 'var(--t-exam)', background: 'var(--t-exam-bg)' },
  project: { color: 'var(--t-project)', background: 'var(--t-project-bg)' },
};

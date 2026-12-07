// 기능 ③ 일자별 계획 프롬프트 v1~v4
//   v1 기준선(docs/prompts-v1.md) / v2 +스키마·JSON 모드 / v3 +규칙 명시·날짜표 제공 / v4 = v3 +위반 피드백
// v1~v3 의 재시도는 "같은 프롬프트로 다시 뽑기", v4 만 위반 내용을 알려 준다.
// → v3 와 v4 의 차이 = 피드백의 효과 (2E 실험에서 측정)
import { tasksJson, PLAN_SCHEMA, PLAN_RULES, calendarTable, taskFacts, feedbackBlock } from './shared.js';

const SYSTEM = '너는 대학생의 일자별 학습 계획을 세우는 도우미다.';
const pj = (priority) => JSON.stringify(priority, null, 2);

const v1 = ({ tasks, settings, priority }) => ({
  system: '',
  user:
    `오늘은 ${settings.today}이다. 나는 하루에 ${settings.dailyHours}시간 공부할 수 있다.\n` +
    '아래 우선순위와 과제 목록을 바탕으로 오늘부터 날짜별 학습 계획을 JSON으로 만들어 줘.\n' +
    '날짜마다 어떤 과제를 몇 시간 할지 적어 줘.\n\n' +
    `우선순위:\n${pj(priority)}\n\n과제 목록:\n${tasksJson(tasks)}`,
  jsonMode: false,
});

const v2 = ({ tasks, settings, priority }) => ({
  system: SYSTEM,
  user:
    `오늘은 ${settings.today}이다. 하루 기본 공부 시간은 ${settings.dailyHours}시간이고, ` +
    `예외 날짜는 ${JSON.stringify(settings.overrides ?? {})} 이다.\n` +
    '우선순위를 반영해 오늘부터 날짜별 학습 계획을 만들어라.\n\n' +
    `${PLAN_SCHEMA}\n\n우선순위:\n${pj(priority)}\n\n과제 목록:\n${tasksJson(tasks)}`,
  jsonMode: true,
});

const v3 = ({ tasks, settings, priority }) => ({
  system: SYSTEM,
  user:
    '우선순위를 반영해 날짜별 학습 계획을 만들어라.\n\n' +
    `${PLAN_RULES}\n\n${PLAN_SCHEMA}\n\n` +
    `날짜별 가용 시간 (코드가 계산한 값):\n${calendarTable(tasks, settings)}\n\n` +
    `과제 (코드가 계산한 값):\n${taskFacts(tasks)}\n\n우선순위:\n${pj(priority)}`,
  jsonMode: true,
});

export const planPrompts = {
  v1: { build: v1, feedback: false },
  v2: { build: v2, feedback: false },
  v3: { build: v3, feedback: false },
  v4: { build: v3, feedback: true, retry: (ctx, prev) => {
    const p = v3(ctx);
    return { ...p, user: p.user + feedbackBlock(prev.text, prev.violations) };
  } },
};

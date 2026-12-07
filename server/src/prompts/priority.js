// 기능 ② 우선순위 프롬프트 v1~v4
//   v1 기준선(docs/prompts-v1.md) / v2 +스키마·JSON 모드 / v3 +코드가 계산한 사실 / v4 = v3 +위반 피드백
import { tasksJson, PRIORITY_SCHEMA, taskFacts, feedbackBlock } from './shared.js';

const SYSTEM = '너는 대학생의 학습 우선순위를 정하는 도우미다.';

const v1 = ({ tasks, settings }) => ({
  system: '',
  user:
    `오늘은 ${settings.today}이다. 아래 과제 목록을 보고 무엇부터 해야 할지 우선순위를 정해 줘.\n` +
    '각 과제마다 순위(rank)와 그 이유(reason)를 한두 문장으로 JSON으로 알려 줘.\n\n' +
    `과제 목록:\n${tasksJson(tasks)}`,
  jsonMode: false,
});

const v2 = ({ tasks, settings }) => ({
  system: SYSTEM,
  user:
    `오늘은 ${settings.today}이다. 아래 과제들의 우선순위를 정하고, 순위마다 근거를 한두 문장으로 써라.\n` +
    '근거에는 마감일·예상 시간·중요도 중 실제 값을 인용하라.\n\n' +
    `${PRIORITY_SCHEMA}\n\n과제 목록:\n${tasksJson(tasks)}`,
  jsonMode: true,
});

const v3 = ({ tasks, settings }) => ({
  system: SYSTEM,
  user:
    `오늘은 ${settings.today}이다. 아래 과제들의 우선순위를 정하고, 순위마다 근거를 한두 문장으로 써라.\n` +
    '근거에는 아래 표의 값만 인용하라 (날짜·요일을 직접 계산하지 말 것).\n\n' +
    `${PRIORITY_SCHEMA}\n\n과제 (코드가 계산한 값):\n${taskFacts(tasks)}`,
  jsonMode: true,
});

export const priorityPrompts = {
  v1: { build: v1, feedback: false },
  v2: { build: v2, feedback: false },
  v3: { build: v3, feedback: false },
  v4: { build: v3, feedback: true, retry: (ctx, prev) => {
    const p = v3(ctx);
    return { ...p, user: p.user + feedbackBlock(prev.text, prev.violations) };
  } },
};

// 프롬프트 공용 조각. 버전마다 "무엇이 추가되었는지"가 보이도록 조각 단위로 나눈다.
import { buildCalendar, lastStudyDay, weekdayKo, compareDate } from '../utils/date.js';

// 과제 목록 (v1: 원본 그대로)
export const tasksJson = (tasks) => JSON.stringify(tasks, null, 2);

// v2: 출력 스키마 명시
export const PRIORITY_SCHEMA =
  '출력은 아래 형식의 JSON 객체 하나만. 설명 문장·코드블록 금지.\n' +
  '{"rankings": [{"taskId": "t1", "rank": 1, "reason": "한두 문장"}]}\n' +
  '- 모든 과제를 정확히 한 번씩 포함하고 rank 는 1부터 겹치지 않게.';

export const PLAN_SCHEMA =
  '출력은 아래 형식의 JSON 객체 하나만. 설명 문장·코드블록 금지.\n' +
  '{"days": [{"date": "YYYY-MM-DD", "sessions": [{"taskId": "t1", "hours": 2}]}]}\n' +
  '- hours 는 0.5 단위 숫자. 같은 날 같은 과제는 한 세션으로 합친다. 날짜는 한 번씩만.';

// v3: 코드가 계산한 사실(날짜·요일·가용 시간·마감 전날)을 그대로 제공 + 제약 명시
export function calendarTable(tasks, settings) {
  const last = tasks.map((t) => lastStudyDay(t.deadline)).sort(compareDate).at(-1);
  return buildCalendar(settings, last)
    .map((c) => `${c.date}(${c.weekday}) 가용 ${c.hours}시간`)
    .join('\n');
}

export function taskFacts(tasks) {
  return tasks
    .map((t) => {
      const ld = lastStudyDay(t.deadline);
      return `${t.id} ${t.title} | 마감 ${t.deadline}(${weekdayKo(t.deadline)}) | ` +
        `공부 가능 마지막 날 ${ld}(${weekdayKo(ld)}) | 예상 ${t.estimatedHours}시간 | 중요도 ${t.importance}`;
    })
    .join('\n');
}

export const PLAN_RULES =
  '반드시 지킬 규칙:\n' +
  '1. 각 과제는 "공부 가능 마지막 날"까지만 배정한다. 마감일 당일과 그 이후는 배정 금지.\n' +
  '2. 날짜별 배정 합계는 그날 가용 시간을 넘지 않는다. 가용 0시간인 날은 비운다.\n' +
  '3. 과제별 배정 합계는 예상 시간과 정확히 같아야 한다.\n' +
  '4. 아래 표에 있는 날짜만 사용한다. 날짜·요일을 직접 계산하지 말고 표를 그대로 쓴다.';

// v4: 검증기 위반 피드백 (재요청 때만 사용)
export function feedbackBlock(prevText, violations) {
  const list = violations.map((v, i) => `${i + 1}. [${v.rule}] ${v.message}`).join('\n');
  return (
    '\n\n---\n' +
    '직전 답변을 코드 검증기가 검사했고 아래 위반이 발견되었다.\n' +
    `${list}\n\n` +
    '직전 답변:\n' + prevText.slice(0, 4000) + '\n\n' +
    '위반을 모두 고친 "전체" 결과를 같은 형식으로 다시 출력하라. 위반이 없던 부분은 가능한 한 유지하라.'
  );
}

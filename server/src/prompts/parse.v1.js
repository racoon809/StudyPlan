// parse v1 — 기능 ① 자연어 일정 → JSON (docs/prompts-v1.md 원문 그대로)
export const version = 'v1';

export function build({ today, text }) {
  return {
    system: '너는 대학생의 과제·시험 일정을 정리하는 도우미다.',
    user:
      `오늘 날짜는 ${today}이다.\n` +
      '아래 문장에서 과제와 시험 일정을 뽑아서 JSON 배열로 정리해 줘.\n' +
      '각 항목에는 title, type(assignment/exam/project), deadline(YYYY-MM-DD),\n' +
      'estimatedHours(숫자), importance(1~5)를 넣어 줘.\n' +
      '모르는 값은 null로 둬.\n\n' +
      text,
    jsonMode: false,
  };
}

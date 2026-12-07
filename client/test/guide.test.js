import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideSteps } from '../src/lib/guide.js';

test('처음: 일정 없음 → ① 이 현재 단계', () => {
  assert.deepEqual(guideSteps({ taskCount: 0, resultStatus: undefined, records: 0, running: false }), { done: [false, false, false], current: 0, allDone: false });
});

test('일정을 넣으면 ② , 검증 통과하면 ③ , 기록이 생기면 끝', () => {
  assert.equal(guideSteps({ taskCount: 2, records: 0, running: false }).current, 1);
  assert.equal(guideSteps({ taskCount: 2, resultStatus: 'FAILED_MAX_RETRIES', records: 0, running: false }).current, 1);   // 실패는 완료 아님
  assert.equal(guideSteps({ taskCount: 2, resultStatus: 'PASSED', records: 0, running: false }).current, 2);
  assert.equal(guideSteps({ taskCount: 2, resultStatus: 'PASSED', records: 0, running: true }).allDone, true);              // 측정 중이어도 ③ 완료
});

test('순서와 상관없이 앞 단계가 비면 그 단계가 현재', () => {
  assert.equal(guideSteps({ taskCount: 0, resultStatus: undefined, records: 3, running: false }).current, 0);
});

// 멘토 피드백: 칸 전체를 누르는 동작에 맞는 문구 ('+' 버튼처럼 보이는 "+ 눌러서 일정 추가" 금지)
test('빈 캘린더 안내 문구는 "날짜를 눌러 일정 추가"이고, 예전 문구는 화면 코드에 남지 않음', async () => {
  const { EMPTY_CAL_HINT } = await import('../src/lib/guide.js');
  assert.equal(EMPTY_CAL_HINT, '날짜를 눌러 일정 추가');
  const fs = await import('node:fs');
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['styles.css', 'components/MonthCalendar.jsx', 'components/StartGuide.jsx']) {
    assert.ok(!read(f).includes('눌러서 일정 추가'), `${f} 에 예전 문구가 남아 있음`);
  }
  assert.match(read('components/MonthCalendar.jsx'), /EMPTY_CAL_HINT/);   // 캘린더가 이 문구를 실제로 그림
});

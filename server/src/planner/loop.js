// 핵심 흐름: 입력 검사 → 사전 검사 → 우선순위(≤2회) → 계획(≤3회, 위반 시 재요청) → 상태 반환
// 상태 5종: PASSED | INFEASIBLE | FAILED_MAX_RETRIES | LLM_ERROR | INVALID_INPUT
// 원칙: AI 는 생성만, 통과/실패 판정은 전부 validator 가 한다.
import crypto from 'node:crypto';
import { callLLM, LLMError } from '../services/llm.js';
import { getPrompts } from '../prompts/index.js';
import { validateInput, checkFeasibility, validatePlan, validatePriority, parsePlanText } from '../validator/validate.js';
import { scheduleEDF } from '../scheduler/edf.js';

export const DEFAULTS = {
  promptVersion: 'v4',
  maxPriorityAttempts: 2,
  maxPlanAttempts: 3,
  validate: true,      // false: 1회만 생성하고 판정만 기록 (검증기 끈 비교 실험용)
  allowFence: true,    // 결정 7-b: ```json 은 벗겨 읽고 FENCED_JSON 경고만 남김
  temperature: 0.2,
};

/**
 * @param {object} input
 * @param {object[]} input.tasks
 * @param {object} input.settings
 * @param {object} [input.options] DEFAULTS 덮어쓰기 + mode('mock'|'live'|'replay') + mock(시나리오 이름)
 */
export async function runPlanner({ tasks, settings, options = {} }) {
  const opt = { ...DEFAULTS, ...options };
  const requestId = crypto.randomBytes(4).toString('hex');
  const attempts = [];
  const base = { requestId, promptVersion: opt.promptVersion, attempts };

  // 1) 입력 검사 ────────────────────────────────────────
  const input = validateInput(tasks, settings);
  if (!input.ok) return { status: 'INVALID_INPUT', ...base, errors: input.errors, calls: 0 };

  // 2) 사전 검사 (AI 호출 0회) ───────────────────────────
  const feas = checkFeasibility(tasks, settings);
  if (!feas.ok) {
    return { status: 'INFEASIBLE', ...base, shortages: feas.shortages, checkpoints: feas.checkpoints, message: feas.message, calls: 0 };
  }

  let prompts;
  try { prompts = getPrompts(opt.promptVersion); }
  catch (e) { return { status: 'INVALID_INPUT', ...base, errors: [{ field: 'options.promptVersion', message: e.message }], calls: 0 }; }

  const ctx = { tasks, settings };
  const call = (stage, attempt, prompt) => callLLM({
    purpose: stage, promptVersion: opt.promptVersion, ...prompt, temperature: opt.temperature,
    mode: opt.mode,
    mockName: opt.mock ? [`${opt.mock}/${stage}.${attempt}`, `${opt.mock}/${stage}`, stage] : stage,
    cacheSalt: `${stage}#${attempt}`,
    meta: { requestId, stage, attempt },
  });

  // 3) 우선순위 단계 ─────────────────────────────────────
  //    실험용 fixedPriority: 계획 단계만 비교하려고 우선순위를 고정 (변인 통제). API 로는 받지 않음
  if (opt.fixedPriority) {
    const v = validatePriority(opt.fixedPriority, ctx);
    if (!v.ok) return { status: 'INVALID_INPUT', ...base, errors: v.violations.map((x) => ({ field: 'options.fixedPriority', message: x.message })), calls: 0 };
  }
  const pr = opt.fixedPriority ? { passed: true, best: { value: opt.fixedPriority } } : await generateUntilValid({
    stage: 'priority', max: opt.maxPriorityAttempts, retry: true,
    build: (prev) => (prev && prompts.priority.feedback ? prompts.priority.retry(ctx, prev) : prompts.priority.build(ctx)),
    call, judge: (text) => validatePriority(text, ctx, { allowFence: opt.allowFence }), attempts,
  });
  if (pr.error) return { status: 'LLM_ERROR', ...base, stage: 'priority', message: pr.error.message, runId: pr.error.runId, calls: attempts.length + 1 };
  if (!pr.passed) return failed(base, 'priority', pr.best, ctx);
  const priority = pr.best.value;

  // 4) 계획 단계 ─────────────────────────────────────────
  const planCtx = { ...ctx, priority };
  const pl = await generateUntilValid({
    stage: 'plan', max: opt.validate ? opt.maxPlanAttempts : 1, retry: opt.validate,
    build: (prev) => (prev && prompts.plan.feedback ? prompts.plan.retry(planCtx, prev) : prompts.plan.build(planCtx)),
    call, judge: (text) => validatePlan(text, ctx, { allowFence: opt.allowFence }), attempts,
  });
  if (pl.error) return { status: 'LLM_ERROR', ...base, stage: 'plan', priority, message: pl.error.message, runId: pl.error.runId, calls: attempts.length + 1 };
  if (!pl.passed) return { ...failed(base, 'plan', pl.best, ctx), priority, validation: opt.validate ? 'on' : 'off' };

  return {
    status: 'PASSED', ...base, priority, plan: pl.best.value,
    bestAttempt: pl.best.attempt, calls: attempts.length, validation: opt.validate ? 'on' : 'off',
  };
}

// 생성 → 판정 → (위반 시) 재요청. 판정은 judge(=validator)만 한다.
async function generateUntilValid({ stage, max, build, call, judge, attempts }) {
  let prev = null;
  const mine = [];
  for (let attempt = 1; attempt <= max; attempt++) {
    let res;
    try {
      res = await call(stage, attempt, build(prev));
    } catch (e) {
      if (e instanceof LLMError) return { error: e };   // 호출 실패는 시도 횟수에 넣지 않고 즉시 중단
      throw e;
    }
    const verdict = judge(res.text);
    const readable = !verdict.violations.some((v) => v.fatal);
    const record = {
      stage, attempt, runId: res.runId, source: res.source, latencyMs: res.latencyMs,
      ok: verdict.ok, violations: verdict.violations, counts: verdict.counts, warnings: verdict.warnings,
      parsed: readable,
      value: readable ? parsePlanText(res.text, { allowFence: true }).plan : null,
    };
    attempts.push(record);
    mine.push(record);
    if (verdict.ok) return { passed: true, best: record };
    prev = { text: res.text, violations: verdict.violations };
  }
  return { passed: false, best: pickBest(mine) };
}

// 최소 위반 시도: ① 파싱된 것 우선 ② 위반 적은 것 ③ 같으면 나중 시도
export function pickBest(list) {
  return [...list].sort((a, b) =>
    (b.parsed - a.parsed) || (a.violations.length - b.violations.length) || (b.attempt - a.attempt))[0];
}

function failed(base, stage, best, ctx) {
  return {
    status: 'FAILED_MAX_RETRIES', ...base, stage,
    bestAttempt: best.attempt,
    plan: stage === 'plan' && best.parsed ? best.value : null,
    remainingViolations: best.violations,
    message: stage === 'plan' && best.parsed
      ? `검증을 통과하지 못한 계획입니다. 표시된 ${best.violations.length}곳은 규칙을 어깁니다. 그대로 따르지 마세요.`
      : `AI가 ${stage === 'plan' ? '읽을 수 있는 계획' : '올바른 우선순위'}을 만들지 못했습니다. 다시 시도하거나 프롬프트 버전을 바꿔 보세요.`,
    alternative: edfAlternative(ctx),
    calls: base.attempts.length,
  };
}

// 멘토 피드백: AI 계획이 끝내 통과하지 못하면 EDF 계획을 "참고용 대안"으로 함께 준다.
//  - AI 결과가 아니다. 중요도·복습 시점·근거를 고려하지 않는 기계적 배정이다.
//  - 사전 검사를 통과한 입력이므로 EDF 는 항상 성공한다 (2B 테스트). 그래도 같은 validator 로 다시 확인해 함께 보낸다.
//  - FAILED_MAX_RETRIES 에서만 준다. PASSED 에는 주지 않는다 (검증·재요청 결과가 주인공).
function edfAlternative({ tasks, settings }) {
  const edf = scheduleEDF(tasks, settings);
  if (!edf.ok) return null;
  const check = validatePlan(edf.plan, { tasks, settings });
  return {
    kind: 'EDF',
    plan: edf.plan,
    violations: check.violations.length,
    note: '참고용 대안: AI가 만든 계획이 아닙니다. 마감이 빠른 과제부터 빈 시간을 채운 기계적 배정으로, 규칙(R1~R5)은 지키지만 중요도·시험 직전 복습·과제 분산은 고려하지 않습니다.',
  };
}

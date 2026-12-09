// POST /api/plan  { tasks, settings, options?: { promptVersion, validate, mode, mock, ... } }
// HTTP 코드는 "요청이 처리되었는가"만 나타내고, 결과의 의미는 본문의 status 로 전달한다.
//   PASSED · INFEASIBLE · FAILED_MAX_RETRIES → 200 (정상 처리된 결과)
//   INVALID_INPUT → 400 · LLM_ERROR → 502
import { Router } from 'express';
import { runPlanner } from '../planner/loop.js';
import { sanitizeOptions } from './options.js';

const HTTP = { PASSED: 200, INFEASIBLE: 200, FAILED_MAX_RETRIES: 200, INVALID_INPUT: 400, LLM_ERROR: 502 };
const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { tasks, settings, options = {} } = req.body ?? {};
    // [보완] 허용 키만 남기던 방식 → 값까지 검사 (모드 상향·시도 횟수·mock 경로 차단)
    const safe = sanitizeOptions(options);
    if (!safe.ok) return res.status(400).json({ status: 'INVALID_INPUT', errors: safe.errors });
    const out = await runPlanner({ tasks, settings, options: safe.options });
    res.status(HTTP[out.status] ?? 500).json(out);
  } catch (e) { next(e); }
});

export default router;

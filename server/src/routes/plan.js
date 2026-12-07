// POST /api/plan  { tasks, settings, options?: { promptVersion, validate, mode, mock, ... } }
// HTTP 코드는 "요청이 처리되었는가"만 나타내고, 결과의 의미는 본문의 status 로 전달한다.
//   PASSED · INFEASIBLE · FAILED_MAX_RETRIES → 200 (정상 처리된 결과)
//   INVALID_INPUT → 400 · LLM_ERROR → 502
import { Router } from 'express';
import { runPlanner } from '../planner/loop.js';

const HTTP = { PASSED: 200, INFEASIBLE: 200, FAILED_MAX_RETRIES: 200, INVALID_INPUT: 400, LLM_ERROR: 502 };
const ALLOWED = ['promptVersion', 'validate', 'mode', 'mock', 'maxPlanAttempts', 'maxPriorityAttempts', 'allowFence'];
const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { tasks, settings, options = {} } = req.body ?? {};
    const safe = Object.fromEntries(Object.entries(options).filter(([k]) => ALLOWED.includes(k)));
    const out = await runPlanner({ tasks, settings, options: safe });
    res.status(HTTP[out.status] ?? 500).json(out);
  } catch (e) { next(e); }
});

export default router;

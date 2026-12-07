// POST /api/parse  { text, today, promptVersion?, options?: { mode, mock } }
//   → 200 { status:'OK', tasks, warnings, runId }
//   → 400 INVALID_INPUT · 422 PARSE_ERROR · 502 LLM_ERROR
import { Router } from 'express';
import { parseTasks } from '../planner/parseTasks.js';

const HTTP = { OK: 200, INVALID_INPUT: 400, PARSE_ERROR: 422, LLM_ERROR: 502 };
const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { text, today, promptVersion = 'v1', options = {} } = req.body ?? {};
    const out = await parseTasks({ text, today, promptVersion, mode: options.mode, mock: options.mock });
    res.status(HTTP[out.status] ?? 500).json(out);
  } catch (e) { next(e); }
});

export default router;

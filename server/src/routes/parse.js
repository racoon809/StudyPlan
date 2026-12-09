// POST /api/parse  { text, today, promptVersion?, options?: { mode, mock } }
//   → 200 { status:'OK', tasks, warnings, runId }
//   → 400 INVALID_INPUT · 422 PARSE_ERROR · 502 LLM_ERROR
import { Router } from 'express';
import { parseTasks } from '../planner/parseTasks.js';
import { sanitizeOptions } from './options.js';

const HTTP = { OK: 200, INVALID_INPUT: 400, PARSE_ERROR: 422, LLM_ERROR: 502 };
const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { text, today, promptVersion = 'v1', options = {} } = req.body ?? {};
    const safe = sanitizeOptions(options);   // [보완] plan 과 같은 규칙 (모드 상향·mock 경로 차단)
    if (!safe.ok) return res.status(400).json({ status: 'INVALID_INPUT', errors: safe.errors });
    const out = await parseTasks({ text, today, promptVersion, mode: safe.options.mode, mock: safe.options.mock });
    res.status(HTTP[out.status] ?? 500).json(out);
  } catch (e) { next(e); }
});

export default router;

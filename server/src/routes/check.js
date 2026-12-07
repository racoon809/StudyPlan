// POST /api/check { tasks, settings } — AI 호출 없이 입력 검사 + 사전 검사만 (표를 고칠 때마다 즉시 피드백)
//   → 200 { status: 'FEASIBLE' | 'INFEASIBLE' | 'INVALID_INPUT', ... }
import { Router } from 'express';
import { validateInput, checkFeasibility } from '../validator/validate.js';

const router = Router();
router.post('/', (req, res) => {
  const { tasks, settings } = req.body ?? {};
  const input = validateInput(tasks, settings);
  if (!input.ok) return res.json({ status: 'INVALID_INPUT', errors: input.errors });
  const f = checkFeasibility(tasks, settings);
  res.json({ status: f.ok ? 'FEASIBLE' : 'INFEASIBLE', checkpoints: f.checkpoints, shortages: f.shortages, message: f.message });
});
export default router;

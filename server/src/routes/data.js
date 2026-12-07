// 회원 데이터 API — 로그인한 사람의 { tasks, settings, timer } 를 읽고 저장
//   GET /api/data            → 200 { data, updatedAt }
//   PUT /api/data { data }   → 200 { updatedAt }      (통째로 교체. 화면이 0.6초 묶어서 보냄)
// 비회원은 이 API 를 쓰지 않는다 (브라우저 localStorage 에 저장)
import { Router } from 'express';
import { wrap } from '../accounts/session.js';
import { cleanDoc, emptyDoc } from '../accounts/doc.js';
import { requireUser } from '../accounts/session.js';

export default function dataRouter(store) {
  const r = Router();
  r.use(requireUser(store));
  r.get('/', (req, res) => {
    const d = store.getData(req.userId);
    res.json({ data: d?.doc ?? emptyDoc(), updatedAt: d?.updatedAt ?? null });
  });
  r.put('/', wrap(async (req, res) => {
    const c = cleanDoc(req.body?.data);
    if (c.error) return res.status(400).json({ status: 'INVALID_INPUT', message: c.error });
    res.json({ updatedAt: await store.setData(req.userId, c.doc) });
  }));
  return r;
}

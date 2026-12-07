// 계정 API — 회원가입(비회원 데이터 승계) · 로그인 · 로그아웃 · 내 정보 · 회원탈퇴
//   POST   /api/auth/signup   { email, password, guest? }            → 201 { user, data, merge }
//   POST   /api/auth/login    { email, password, guest?, mergeGuest? } → 200 { user, data, merge? }
//   POST   /api/auth/logout                                           → 204
//   GET    /api/auth/me                                               → 200 { user | null }
//   DELETE /api/auth/account  { password }                            → 200 { deleted: true, removed }
// 오류는 { status: 코드, message } — 화면은 message 를 그대로 보여 준다
import { Router } from 'express';
import { wrap } from '../accounts/session.js';
import { hashPassword, verifyPassword, burnTime } from '../accounts/password.js';
import { cleanDoc, emptyDoc, isEmptyDoc } from '../accounts/doc.js';
import { mergeDocs } from '../accounts/merge.js';
import { readToken, setCookie, clearCookie, requireUser } from '../accounts/session.js';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const publicUser = (u) => ({ id: u.id, email: u.email, createdAt: u.createdAt });
const bad = (res, code, status, message) => res.status(code).json({ status, message });

// 로그인 실패 5번이면 5분 잠금 (이메일별, 메모리). 비밀번호 대입 공격을 느리게 만든다
const MAX_FAIL = 5; const LOCK_MS = 5 * 60 * 1000;
export function createLimiter(now = () => Date.now()) {
  const m = new Map();
  return {
    locked: (k) => { const e = m.get(k); return !!e && e.until > now(); },
    fail: (k) => { const e = m.get(k) ?? { n: 0, until: 0 }; e.n += 1; if (e.n >= MAX_FAIL) { e.until = now() + LOCK_MS; e.n = 0; } m.set(k, e); },
    ok: (k) => m.delete(k),
  };
}

export default function authRouter(store, limiter = createLimiter()) {
  const r = Router();

  r.post('/signup', wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!EMAIL.test(email)) return bad(res, 400, 'INVALID_INPUT', '이메일 형식이 올바르지 않습니다');
    if (password.length < 8 || password.length > 128) return bad(res, 400, 'INVALID_INPUT', '비밀번호는 8~128자로 입력하세요');
    if (store.findByEmail(email)) return bad(res, 409, 'EMAIL_TAKEN', '이미 가입된 이메일입니다. 로그인해 주세요');
    const g = cleanDoc(req.body?.guest);
    if (g.error) return bad(res, 400, 'INVALID_INPUT', g.error);
    // 새 계정은 비어 있으므로 병합 = 비회원 데이터 그대로 (같은 함수로 처리해 규칙을 한 곳에 둔다)
    const { doc, report } = mergeDocs(emptyDoc(), g.doc);
    let user;
    try { user = await store.createUser(email, await hashPassword(password), doc); }   // 해시 계산(비동기) 중 같은 이메일이 먼저 가입했을 수 있음
    catch (e) { if (e.code === 'EMAIL_TAKEN') return bad(res, 409, 'EMAIL_TAKEN', '이미 가입된 이메일입니다. 로그인해 주세요'); throw e; }
    setCookie(res, await store.createSession(user.id));
    res.status(201).json({ user: publicUser(user), data: doc, merge: report });
  }));

  r.post('/login', wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (limiter.locked(email)) return bad(res, 429, 'TOO_MANY_ATTEMPTS', '로그인 실패가 많아 5분간 잠겼습니다. 잠시 후 다시 시도하세요');
    const user = store.findByEmail(email);
    const ok = user ? await verifyPassword(password, user.pw) : (await burnTime(password), false);
    if (!ok) { limiter.fail(email); return bad(res, 401, 'BAD_CREDENTIALS', '이메일 또는 비밀번호가 맞지 않습니다'); }
    limiter.ok(email);
    let doc = store.getData(user.id)?.doc ?? emptyDoc();
    let merge = null;
    if (req.body?.mergeGuest) {
      const g = cleanDoc(req.body?.guest);
      if (g.error) return bad(res, 400, 'INVALID_INPUT', g.error);
      if (!isEmptyDoc(g.doc)) { ({ doc, report: merge } = mergeDocs(doc, g.doc)); await store.setData(user.id, doc); }
    }
    setCookie(res, await store.createSession(user.id));
    res.json({ user: publicUser(user), data: doc, merge });
  }));

  r.post('/logout', wrap(async (req, res) => {
    await store.deleteSession(readToken(req));
    clearCookie(res); res.status(204).end();
  }));

  r.get('/me', (req, res) => {
    const s = store.getSession(readToken(req));
    res.json({ user: s ? publicUser(store.getUser(s.userId)) : null });
  });

  // 탈퇴는 로그인 상태 + 비밀번호 재확인 (자리를 비운 사이 남이 지우는 것 방지)
  r.delete('/account', requireUser(store), wrap(async (req, res) => {
    const user = store.getUser(req.userId);
    if (!(await verifyPassword(String(req.body?.password ?? ''), user.pw))) return bad(res, 401, 'BAD_CREDENTIALS', '비밀번호가 맞지 않습니다');
    const removed = await store.deleteUser(user.id);
    clearCookie(res);
    res.json({ deleted: true, removed });
  }));

  return r;
}

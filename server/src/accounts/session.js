// 로그인 쿠키 읽기·쓰기 + "로그인 필요" 미들웨어
//   쿠키: HttpOnly(자바스크립트로 못 읽음 → XSS 로 토큰 탈취 방지), SameSite=Strict(다른 사이트에서 보낸 요청엔 안 실림 → CSRF 방지)
//   Secure 는 https 에서만 붙는다 (과제 실행은 http://localhost 라서 COOKIE_SECURE=1 일 때만)
import { SESSION_DAYS } from './store.js';
export const COOKIE = 'sp_session';

export function readToken(req) {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}
const attrs = () => `HttpOnly; SameSite=Strict; Path=/${process.env.COOKIE_SECURE === '1' ? '; Secure' : ''}`;
export const setCookie = (res, token) => res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Max-Age=${SESSION_DAYS * 86400}; ${attrs()}`);
export const clearCookie = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; ${attrs()}`);

export const requireUser = (store) => (req, res, next) => {
  const s = store.getSession(readToken(req));
  if (!s) return res.status(401).json({ status: 'UNAUTHORIZED', message: '로그인이 필요합니다' });
  req.userId = s.userId; req.token = readToken(req);
  next();
};

// Express 4 는 async 함수에서 난 오류를 잡지 못한다 → 그대로 두면 요청이 멈추고 Node 가 프로세스를 끈다.
// 모든 async 라우트를 이것으로 감싸 오류를 app.js 의 오류 처리기(500)로 넘긴다
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

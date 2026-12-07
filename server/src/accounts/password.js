// 비밀번호 해시 (Node 내장 crypto.scrypt, 외부 라이브러리 없음)
//   저장 형식: "scrypt$<N>$<salt base64>$<hash base64>"  — 원문 비밀번호는 어디에도 저장하지 않는다
//   비교는 timingSafeEqual (비교 시간으로 정답을 추측하는 공격 방지)
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const N = 16384; const KEYLEN = 64;
const run = (pw, salt, n) => new Promise((ok, fail) =>
  scrypt(pw, salt, KEYLEN, { N: n, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? fail(e) : ok(k))));

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString('base64')}$${(await run(pw, salt, N)).toString('base64')}`;
}

export async function verifyPassword(pw, stored) {
  const [alg, n, salt, hash] = String(stored ?? '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expect = Buffer.from(hash, 'base64');
  const got = await run(pw, Buffer.from(salt, 'base64'), Number(n));
  return got.length === expect.length && timingSafeEqual(got, expect);
}

// 없는 이메일로 로그인할 때도 같은 시간이 걸리게 (가입 여부를 응답 시간으로 알아내지 못하게)
let dummy = null;
export async function burnTime(pw) { dummy ??= await hashPassword('dummy-password'); await verifyPassword(pw, dummy); }

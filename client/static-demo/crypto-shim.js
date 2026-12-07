// 정적 시연판 전용: planner/loop.js 가 요청 번호를 만들 때 쓰는 randomBytes 만 흉내 낸다 (보안 용도 아님).
export function randomBytes(n) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return { toString: () => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
export default { randomBytes };

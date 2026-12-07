// 계정 저장소: JSON 파일 하나 (과제 범위의 의도적 선택 — 외부 DB 없이 실행·채점 가능)
//   { users: {id: {id, email, pw, createdAt}}, data: {userId: {doc, updatedAt}}, sessions: {토큰해시: {userId, exp}} }
//   · 쓰기는 임시 파일에 쓴 뒤 이름 바꾸기(rename) → 쓰는 도중 꺼져도 파일이 반쯤 깨지지 않음
//   · 쓰기는 한 줄로 세워(순서 보장) 동시에 두 번 써서 섞이는 일이 없게
//   · 세션 토큰은 원문이 아니라 SHA-256 해시만 저장 → 파일이 유출돼도 그 값으로 로그인할 수 없음
//   · file 이 null 이면 메모리에만 (테스트용)
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID, createHash } from 'node:crypto';

const sha = (s) => createHash('sha256').update(s).digest('hex');
export const SESSION_DAYS = 7;

export function createStore(file = null, { now = () => Date.now() } = {}) {
  let db = null;
  let chain = Promise.resolve();

  function load() {
    if (db) return db;
    db = { users: {}, data: {}, sessions: {} };
    if (file && fs.existsSync(file)) {
      try { db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { throw new Error(`계정 저장 파일을 읽을 수 없습니다: ${e.message}`); }
    }
    return db;
  }
  function persist() {
    if (!file) return Promise.resolve();
    const snapshot = JSON.stringify(db);
    chain = chain.then(async () => {
      await fs.promises.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, snapshot, { mode: 0o600 });
      await fs.promises.rename(tmp, file);
    });
    return chain;
  }

  return {
    findByEmail(email) { return Object.values(load().users).find((u) => u.email === email) ?? null; },
    getUser(id) { return load().users[id] ?? null; },
    // 같은 이메일 확인과 생성을 await 없이 한 번에 → 동시에 두 번 가입해도 계정은 하나 (Node 는 이 구간을 끊지 않음)
    async createUser(email, pw, doc) {
      const d = load();
      if (Object.values(d.users).some((u) => u.email === email)) throw Object.assign(new Error('이미 가입된 이메일입니다'), { code: 'EMAIL_TAKEN' });
      const id = randomUUID();
      d.users[id] = { id, email, pw, createdAt: new Date(now()).toISOString() };
      d.data[id] = { doc, updatedAt: now() };
      await persist(); return d.users[id];
    },
    getData(id) { return load().data[id] ?? null; },
    async setData(id, doc) { const d = load(); d.data[id] = { doc, updatedAt: now() }; await persist(); return d.data[id].updatedAt; },
    /** 계정·데이터·그 계정의 모든 세션을 지운다. 지운 양을 돌려준다 */
    async deleteUser(id) {
      const d = load(); const doc = d.data[id]?.doc;
      const removed = { tasks: doc?.tasks?.length ?? 0, records: doc?.timer?.records?.length ?? 0, sessions: 0 };
      for (const [h, s] of Object.entries(d.sessions)) if (s.userId === id) { delete d.sessions[h]; removed.sessions += 1; }
      delete d.users[id]; delete d.data[id];
      await persist(); return removed;
    },
    async createSession(userId) {
      const token = randomBytes(32).toString('base64url');
      const d = load();
      for (const [h, s] of Object.entries(d.sessions)) if (s.exp < now()) delete d.sessions[h];   // 만료된 것 청소
      d.sessions[sha(token)] = { userId, exp: now() + SESSION_DAYS * 864e5 };
      await persist(); return token;
    },
    getSession(token) {
      if (!token) return null;
      const s = load().sessions[sha(token)];
      if (!s || s.exp < now() || !load().users[s.userId]) return null;
      return s;
    },
    async deleteSession(token) { if (token && load().sessions[sha(token)]) { delete db.sessions[sha(token)]; await persist(); } },
    flush: () => chain,
    _raw: () => load(),
  };
}

// Express 앱 정의 (테스트에서 포트 없이 재사용하려고 index.js 와 분리)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import parseRouter from './routes/parse.js';
import planRouter from './routes/plan.js';
import checkRouter from './routes/check.js';
import authRouter from './routes/auth.js';
import dataRouter from './routes/data.js';
import { createStore } from './accounts/store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// 계정 저장 파일 (git·제출 zip 제외). 테스트는 createApp({ store: createStore(null) }) 로 메모리 저장소를 넣는다
export const DEFAULT_STORE = process.env.ACCOUNT_STORE ?? path.resolve(here, '../storage/accounts.json');

export function createApp({ store = createStore(DEFAULT_STORE), limiter } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // 회원 데이터 저장은 타이머 기록이 쌓이면 커진다 (최대 5000건 ≈ 0.6MB) → 이 경로만 1MB. 나머지는 200KB 그대로
  // (먼저 읽힌 본문은 아래 전역 파서가 다시 읽지 않는다)
  app.use('/api/data', express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '200kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: process.env.LLM_MODE ?? 'mock', model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash' });
  });
  app.use('/api/parse', parseRouter);
  app.use('/api/plan', planRouter);
  app.use('/api/check', checkRouter);
  app.use('/api/auth', authRouter(store, limiter));
  app.use('/api/data', dataRouter(store));

  // client 를 빌드해 두면(client/dist) 서버 하나로 화면까지 제공 → http://localhost:3001
  const dist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // 깨진 JSON 본문 등
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ status: 'INVALID_INPUT', errors: [{ field: 'body', message: '요청 본문이 올바른 JSON 이 아닙니다' }] });
    }
    if (err.type === 'entity.too.large') return res.status(413).json({ status: 'INVALID_INPUT', message: '보낸 데이터가 너무 큽니다' });
    console.error(err);   // 자세한 원인은 서버 콘솔에만. 브라우저에는 파일 경로 같은 내부 정보를 보내지 않는다
    res.status(500).json({ status: 'SERVER_ERROR', message: '서버 내부 오류가 발생했습니다. 잠시 후 다시 시도하세요' });
  });
  return app;
}

// 정적 시연판 빌드 설정: 화면 코드는 그대로, 서버 API 는 브라우저 안의 mock-api 로 대신한다.
//   npm run build:site  →  저장소 루트 site/ (GitHub Pages 로 그대로 공개, 로컬에서도 열림)
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const LLM = path.resolve(here, '../server/src/services/llm.js');

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'studyplan-static-demo',
      enforce: 'pre',
      // 서버의 Gemini 호출 창구를 브라우저용 고정 응답 창구로 바꾼다
      async resolveId(source, importer) {
        if (source === 'node:crypto') return path.resolve(here, 'static-demo/crypto-shim.js');
        if (importer && source.endsWith('services/llm.js') && path.resolve(path.dirname(importer), source) === LLM) {
          return path.resolve(here, 'static-demo/llm-browser.js');
        }
        return null;
      },
      // 진입점만 정적 시연판용으로 바꾼다 (index.html 은 로컬 실행과 공유)
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html
          .replace('/src/main.jsx', '/static-demo/main.jsx')
          .replace('<title>studyplan — AI 학습 계획 + 코드 검증</title>', '<title>studyplan 정적 시연판 — mock 고정 응답</title>'),
      },
    },
    {
      // 파일을 더블클릭해 file:// 로 열어도 동작하도록 모듈 스크립트 대신 일반 스크립트(defer)로 싣는다
      name: 'studyplan-classic-script',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler: (html) => html.replace(/<script type="module" crossorigin src=/g, '<script defer src=').replace(/ crossorigin(?=[ >])/g, ''),
      },
    },
  ],
  resolve: { alias: { dayjs: path.resolve(here, '../server/node_modules/dayjs') } },
  build: {
    outDir: path.resolve(here, '../site'),
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: { output: { format: 'iife' } },
  },
});

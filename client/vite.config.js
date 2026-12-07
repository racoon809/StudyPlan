import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api 요청은 Express 서버(3001)로 전달 → CORS 설정 불필요
// data/ 폴더(시연 데이터)를 클라이언트에서 import 할 수 있게 상위 폴더 접근 허용
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3001' },
    fs: { allow: ['..'] },
  },
  preview: { port: 4173, proxy: { '/api': 'http://localhost:3001' } },
});

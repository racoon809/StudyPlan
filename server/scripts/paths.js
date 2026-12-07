// 실험·점검 스크립트 공통 경로. 어느 폴더에서 실행하든(작업 디렉터리 무관), 어느 OS 든 같은 파일을 찾는다.
//
// 예전 버그: new URL('../../', import.meta.url).pathname 을 경로로 썼다.
//   - Windows: '/C:/Users/…' 처럼 앞에 '/' 가 붙어 path.join 결과가 '\C:\Users\…' → 파일을 못 찾음
//   - 모든 OS: 폴더 이름의 한글·공백이 '%EC%8A%B9…' '%20' 으로 남아 → ENOENT (예: C:\Users\승하\바탕 화면\studyplan)
// → fileURLToPath 로 운영체제 경로로 바꾼다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const EXP_DIR = path.join(ROOT, 'experiments');

// server/.env 를 작업 디렉터리와 상관없이 읽는다.
//   예전: import 'dotenv/config' 는 "지금 폴더"의 .env 만 읽어서, 저장소 맨 위에서 node server/scripts/experiment.js 로 실행하면
//   GEMINI_API_KEY·GEMINI_MODEL 이 비어 live 호출이 전부 호출 오류가 되거나 다른 모델로 기록됐다.
// 이미 셸에서 지정한 값(LLM_MODE=mock … 등)이 우선한다 (override: false)
dotenv.config({ path: path.join(ROOT, 'server', '.env'), override: false, quiet: true });

/**
 * --file 값 → 실제 파일 경로.
 *   'demo-tasks.json'                     → <ROOT>/data/demo-tasks.json  (기존 사용법)
 *   'data/demo-tasks.json', '..\data\x.json', 'C:\…\x.json' → 그 경로가 실제로 있으면 그대로 (작업 디렉터리 기준)
 * 못 찾으면 어디를 찾아봤는지 알려 주고 종료한다.
 */
export function dataFile(name) {
  const tried = [path.resolve(name), path.join(DATA_DIR, name), path.join(DATA_DIR, path.basename(name))];
  const hit = tried.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
  if (hit) return hit;
  console.error(`입력 파일을 찾을 수 없습니다: ${name}\n찾아본 곳:\n  ${[...new Set(tried)].join('\n  ')}`);
  process.exit(1);
}

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** 실험 기록 경로를 문서·화면에 적을 때: OS 와 관계없이 '/' 로 (Windows 의 '\' 때문에 문서 경로가 달라지지 않게) */
export const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

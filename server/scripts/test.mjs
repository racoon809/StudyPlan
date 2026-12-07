// npm test 실행기: test/*.test.js 를 찾아 node --test 에 파일 목록으로 넘긴다.
// 이유: package.json 에 "test/**/*.test.js" 처럼 glob 을 쓰면 Node 20 은 glob 을 펼치지 못해 실패하고
//       ("Could not find …/test/**/*.test.js"), 폴더(test/)를 넘기면 Node 22 가 실패한다.
//       파일 목록을 직접 넘기면 Node 20·22, Windows(cmd·PowerShell)·macOS·Linux 모두 같은 방식으로 동작한다.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = fs.readdirSync(path.join(root, 'test')).filter((f) => f.endsWith('.test.js')).sort().map((f) => path.join('test', f));
const r = spawnSync(process.execPath, ['--test', ...files, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, dataFile, rel } from '../scripts/paths.js';

// 실험 스크립트 경로 (멘토 피드백: Windows·작업 디렉터리·데모 입력 파일을 못 찾는 문제)
test('ROOT 는 운영체제 경로(퍼센트 인코딩 없음)이고 --file 은 이름·상대 경로·절대 경로 모두 같은 파일', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'data', 'demo-input.txt')), 'data/demo-input.txt 를 ROOT 에서 찾아야 함');
  assert.ok(!ROOT.includes('%'), `ROOT 에 URL 인코딩이 남음: ${ROOT}`);
  const want = path.join(ROOT, 'data', 'demo-tasks.json');
  assert.equal(dataFile('demo-tasks.json'), want);
  assert.equal(dataFile(want), want);
  assert.equal(dataFile(path.relative(process.cwd(), want)), want);
  assert.equal(rel(want), 'data/demo-tasks.json');   // 문서·config 에는 OS 와 무관하게 '/'
});

test('scripts/ 는 new URL(…).pathname 을 파일 경로로 쓰지 않는다 (Windows 에서 /C:/… · 한글 폴더 %EC… 로 깨짐)', () => {
  const dir = path.join(ROOT, 'server', 'scripts');
  for (const f of fs.readdirSync(dir).filter((x) => /\.m?js$/.test(x))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /import\.meta\.url\)\.pathname/, `${f}`);
  }
});

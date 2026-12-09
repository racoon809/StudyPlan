// 푸시·제출 전 점검: "git 이 실제로 올릴 파일"만 보고, 올리면 안 되는 것이 섞였는지 확인한다.
//   node tools/check-before-push.mjs        (저장소 맨 위 폴더에서)
// 확인하는 것
//   1. 경로: .env(예시 파일 제외), server/storage, node_modules, client/dist, experiments/_mock, 키 파일
//   2. 내용: Gemini·Google API 키(AIza…), Anthropic 키(sk-ant-…), "GEMINI_API_KEY=값", 비밀번호 해시(scrypt$…)
//   3. 크기: 5MB 넘는 파일
// 문제가 있으면 목록을 보여 주고 종료 코드 1 (아무것도 고치거나 지우지 않는다)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
let files;
try {
  // 이미 추적 중인 파일 + 새 파일 중 .gitignore 에 걸리지 않는 것 = 다음 커밋에 들어갈 수 있는 전부
  files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
} catch {
  console.error('git 저장소 안에서 실행하세요 (git init 또는 git clone 후)');
  process.exit(2);
}

const BAD_PATH = [
  [/(^|\/)\.env($|\.(?!example$))/, '.env (API 키)'],
  [/(^|\/)server\/storage\//, '계정 저장 파일 (비밀번호 해시·개인 데이터)'],
  [/(^|\/)node_modules\//, 'node_modules'],
  [/(^|\/)client\/dist\//, '빌드 결과물 (다시 만들 수 있음)'],
  [/(^|\/)experiments\/_mock\//, 'mock 실험 (실험 결과 아님)'],
  [/mnu_gateway_key\.txt$|\.(pem|key|p12)$/i, '키 파일'],
];
const BAD_TEXT = [
  [/AIza[0-9A-Za-z_-]{35}/, 'Google/Gemini API 키'],
  // [보완 2026-12] 2026-05-28 이후 AI Studio 새 키는 'AQ.' 로 시작하는 인증 키(auth key) 형식
  [/\bAQ\.[0-9A-Za-z_-]{20,}/, 'Gemini API 키 (AQ. 인증 키)'],
  [/sk-ant-[A-Za-z0-9_-]{20,}/, 'Anthropic API 키'],
  [/GEMINI_API_KEY\s*=\s*["']?[A-Za-z0-9_-]{20,}/, 'GEMINI_API_KEY 값'],
  [/scrypt\$\d+\$[A-Za-z0-9+/=]{16,}\$/, '비밀번호 해시'],
];
const problems = [];
for (const f of files) {
  for (const [re, why] of BAD_PATH) if (re.test(f)) problems.push(`${f}  ← ${why}`);
  let st; try { st = fs.statSync(f); } catch { continue; }   // 지워진 파일
  if (st.size > 5 * 1024 * 1024) problems.push(`${f}  ← 5MB 초과 (${(st.size / 1048576).toFixed(1)}MB)`);
  if (st.size > 1024 * 1024 || /\.(png|jpe?g|gif|pdf|zip|mp4|ico|woff2?)$/i.test(f)) continue;
  const text = fs.readFileSync(f, 'utf8');
  for (const [re, why] of BAD_TEXT) if (re.test(text)) problems.push(`${f}  ← 내용에 키·비밀 값으로 보이는 것 (${why})`);
}
console.log(`검사한 파일 ${files.length}개`);
if (problems.length) {
  console.log(`\n올리면 안 되는 것 ${problems.length}건:\n  ${problems.join('\n  ')}`);
  console.log('\n→ .gitignore 에 추가하거나, 이미 추적 중이면  git rm --cached <파일>  후 다시 실행하세요. 키가 한 번이라도 푸시됐다면 키를 새로 발급하세요.');
  process.exit(1);
}
console.log('문제 없음: .env·계정 파일·node_modules·빌드 결과·키 값이 포함되지 않았습니다.');

// 정적 시연판을 "파일 하나"로 만든다: site/assets/*.js 를 site/index.html 안에 넣고 assets 폴더를 지운다.
// 이유: index.html 하나만 복사해 더블클릭(file://)해도 서버·인터넷·API 키 없이 바로 열리게 하려는 것.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site');
const htmlPath = path.join(SITE, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const tag = /<script defer src="\.\/assets\/([^"]+\.js)"><\/script>\s*/;
const m = html.match(tag);
if (!m) throw new Error('site/index.html 에서 스크립트 태그를 찾지 못했습니다 (build:site 를 먼저 실행)');
const js = fs.readFileSync(path.join(SITE, 'assets', m[1]), 'utf8').replace(/<\/script/gi, '<\\/script');
// 화면 요소(#root)가 만들어진 뒤 실행되도록 body 끝에 넣는다
html = html.replace(tag, '').replace('</body>', () => `<script>\n${js}\n</script>\n</body>`);
fs.writeFileSync(htmlPath, html);
fs.rmSync(path.join(SITE, 'assets'), { recursive: true, force: true });
console.log(`site/index.html 하나로 합침 (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);

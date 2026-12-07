# 실행 가이드 · Windows 확인 체크리스트 · 트러블슈팅

스터디 플랜 (StudyPlan)

목표: GitHub 에서 받은 사람이 **README 절차만으로** 같은 결과(테스트 108 · 33 통과, 화면 실행)를 얻는 것. 2026-12-04 기준으로 Linux 에서만 확인했고, Windows 실제 PC 는 아직 확인하지 못했다 (2절 결과 칸 "미확인").

## 1. 새 PC 에서 처음부터 (모든 OS 공통 순서)

| 단계 | 명령 (Windows PowerShell) | macOS · Linux | 기대 결과 |
|---|---|---|---|
| 0 | `node -v` · `git --version` | 같음 | Node **v20 이상** (v20·v22 확인됨) |
| 1 | `git clone <저장소 주소>` → `cd <폴더>` | 같음 | 폴더 이름에 한글·공백이 있어도 된다 |
| 2 | `cd server; npm ci` | `cd server && npm ci` | 오류 없이 설치 (`package-lock.json` 그대로) |
| 3 | `Copy-Item .env.example .env` | `cp .env.example .env` | `.env` 생성 (기본 `LLM_MODE=mock`, 키 없이 실행 가능) |
| 4 | `npm test` | 같음 | 마지막 줄 근처 `# pass 108` · `# fail 0` |
| 5 | `cd ..\client; npm ci; npm test` | `cd ../client && npm ci && npm test` | `# pass 33` · `# fail 0` |
| 6 | `npm run build` | 같음 | `client/dist/` 생성, `✓ built` |
| 7 | `cd ..\server; npm start` | `cd ../server && npm start` | `studyplan server http://localhost:3001  (LLM_MODE=mock)` |
| 8 | 브라우저에서 `http://localhost:3001` → **데모 과제** → **AI 학습 계획 생성** | 같음 | 상태 바 "AI 학습 계획 검증 완료", 오른쪽 "mock 고정 응답" |
| 9 (선택) | `py scripts\contrast.py` (client 폴더) | `python3 scripts/contrast.py` | `총 56쌍 중 부족 0 건` |
| 10 (선택) | `node tools\check-before-push.mjs` (저장소 맨 위, git 저장소일 때) | `node tools/check-before-push.mjs` | `문제 없음` |

실제 AI 로 실행: `server/.env` 에 `GEMINI_API_KEY=…`, `GEMINI_MODEL=…`, `LLM_MODE=live` → `npm start` → 화면 오른쪽 위 "실제 호출 (live)". 연결만 먼저 확인: `npm run test:llm` (server 폴더).

개발 모드(화면 수정하며 보기): 서버 `npm start` + 다른 창에서 `cd client; npm run dev` → `http://localhost:5173`.

## 2. Windows 확인 체크리스트

승하가 Windows PC 에서 직접 확인하고 결과 칸을 채운다. 하나라도 다르면 4절 트러블슈팅 → 그래도 안 되면 결과 칸에 그대로 적는다 (숨기지 않음).

환경: **미확인** (2026-12-04 기준 Windows PC 에서 돌려 보지 못했다). 확인하면 Windows 버전 · PowerShell 버전(`$PSVersionTable.PSVersion`) · Node 버전 · 경로에 한글·공백이 있는지 · 날짜를 적는다. Linux 에서 확인한 것은 3절 표에 있다.

| # | 확인할 것 | 명령 / 방법 | 기대 결과 | 결과 |
|---|---|---|---|---|
| W1 | 한글·공백 경로에 clone | 예: `C:\Users\…\바탕 화면\AI 실습\studyplan` | clone 성공 | 미확인 |
| W2 | 서버 설치·테스트 | 1절 2~4 | 108 통과 | 미확인 |
| W3 | 화면 설치·테스트·빌드 | 1절 5~6 | 33 통과, 빌드 성공 | 미확인 |
| W4 | 서버 하나로 실행 | 1절 7~8 | 데모 과제 → 계획 생성 → 검증 상세 펼치기 | 미확인 |
| W5 | 대비 점검 | `py scripts\contrast.py` | 부족 0 건 | 미확인 |
| W6 | mock 실험 1회 (경로 처리 확인) | 저장소 맨 위에서 `node server\scripts\experiment.js --mode mock --runs 1 --name win-check` → `cd server; npm run summarize -- win-check` | `experiments\_mock\win-check\summary.md` 생성 | 미확인 |
| W7 | live 연결 (키 있을 때) | `npm run test:llm` (server, `.env` 의 `LLM_MODE=live`) | 응답 출력, 오류 없음 | 미확인 |
| W8 | 브라우저 흐름 점검 (선택) | [client/e2e/README.md](../client/e2e/README.md) 의 Windows 명령 | 6종 통과 | 미확인 |
| W9 | 비밀 정보 점검 | `node tools\check-before-push.mjs` | 문제 없음 | 미확인 |
| W10 | 줄바꿈 | `git status` (clone 직후) | 바뀐 파일 없음 (`.gitattributes` 가 LF 고정) | 미확인 |

## 3. 다른 환경 재현 검증 (GitHub 업로드 후)

업로드한 저장소가 **다른 사람 PC 에서도** README 대로 실행되는지 확인하는 방법이다. 지금 작업 폴더가 아니라 **새 폴더**에서 한다 (작업 폴더에는 `.env`·`node_modules`·빌드 결과가 이미 있어서 빠진 파일을 못 찾는다).

1. GitHub 웹에서 **Code → Download ZIP** (또는 다른 폴더에 `git clone`)
2. 새 폴더에 풀고, README 6.3절(Windows)·6.4절(macOS·Linux) 명령만 그대로 따라 한다 (다른 명령을 덧붙이지 않음)
3. 아래 표를 채운다. 실패한 단계가 있으면 README 에 빠진 절차가 있다는 뜻이므로 README 를 고치고 다시 1번부터

| 환경 | 날짜 | Node | 108 / 33 | 화면 실행 | 비고 |
|---|---|---|---|---|---|
| Linux · 제출 ZIP 을 새 폴더에 풀어서 (GitHub 업로드 전) | 2026-12-04 | v22.23.5 | 108 / 33 통과 | 빌드 성공, `npm start` 후 서버 응답 확인 | 대비 56쌍 부족 0, 푸시 점검 "문제 없음". Claude 작업 환경(Linux)에서 돌린 결과다 |
| Windows 실제 PC | 미확인 | — | — | — | 2절 체크리스트로 확인할 예정 |

GitHub 저장소에서 함께 확인할 것: `.env`·`server/storage/`·`node_modules/`·`client/dist/` 가 **없고**, `docs/images/` 의 그림이 README 에서 보인다.

## 4. 트러블슈팅

| 증상 | 원인 | 해결 |
|---|---|---|
| PowerShell: "이 시스템에서 스크립트를 실행할 수 없으므로 npm.ps1 파일을 로드할 수 없습니다" | PowerShell 실행 정책 | `npm.cmd ci` 처럼 `npm.cmd` 로 실행, 또는 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `'node'은(는) … 인식되지 않습니다` | Node 미설치 또는 PATH | Node 20 이상 설치 후 **새 터미널** |
| Node 18 이하에서 설치·테스트 오류 | 확인한 버전은 Node 20·22 뿐 | Node 20 이상 설치 (README 6.1절) |
| `npm ci` 실패: lock 파일 불일치 | `package.json` 을 손으로 고침 | 고친 것을 되돌리거나 `npm install` 후 lock 파일도 함께 커밋 |
| 브라우저에 `Cannot GET /` | 화면을 빌드하지 않음 (`client/dist` 없음) | `cd client; npm run build` → **서버를 다시 시작** (서버는 시작할 때 dist 를 찾는다) |
| `EADDRINUSE :::3001` | 3001 포트를 다른 프로그램이 사용 | 기존 서버 창 종료, 또는 `$env:PORT=3002; npm start` |
| 화면 상태 "호출 실패", 서버 콘솔 `GEMINI_API_KEY 가 없습니다` | live 인데 키 없음 | `server/.env` 에 키 입력, 또는 `LLM_MODE=mock` |
| `Gemini HTTP 429` | 무료 호출 한도 | 잠시 뒤 다시. 실험은 Ctrl+C 후 다음 날 `--resume` (실패 행은 지우지 않음) |
| `Gemini HTTP 400` / `404` | 모델 이름 오류 또는 사용할 수 없는 모델 | `GEMINI_MODEL` 확인 (AI Studio 의 모델 목록) |
| `Gemini HTTP 403` | 키 권한 | AI Studio 에서 키 다시 확인·발급 |
| `py` 가 없음 | Python 미설치 (대비 점검만 필요) | Python 3 설치, 또는 `python scripts\contrast.py` |
| 브라우저 흐름 점검: Chrome 을 못 찾음 | 기본 경로가 Linux 기준 | `$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"` |
| 실험 스크립트가 `data/demo-tasks.json` 을 못 찾음 (예전 코드) | `URL.pathname` 경로 (고침, README 7.5절 "글자 대비 및 실행 경로 개선") | 최신 코드인지 확인 (`server/scripts/paths.js` 가 있어야 함) |
| 화면 "오늘"이 11/24 로 보임 | "데모 과제"는 재현용 기준일 11/24 고정 | 정상. 새 일정은 실제 날짜로 시작한다 |
| clone 직후 `git status` 에 수정된 파일이 잔뜩 | 줄바꿈 변환 | `git add --renormalize .` 후 확인 (`.gitattributes` 가 LF 고정) |

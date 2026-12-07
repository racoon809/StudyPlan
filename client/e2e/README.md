# 브라우저 흐름 점검 (선택)

`npm test`(서버 108 · 화면 33)는 규칙과 API를 확인한다. 이 폴더는 **화면을 실제 Chrome 으로 눌러 보며** 흐름이 이어지는지 확인하는 스크립트 6종이다.
실행·채점에 필수는 아니며, 화면을 고친 뒤 회귀 확인용으로 쓴다. 출력은 각 단계의 화면 글자이고, 마지막 줄에 화면 오류(pageerror) 목록이 나온다.

| 스크립트 | 확인하는 것 |
|---|---|
| `stage2-verify.mjs` | 통과·1차 시도 보기·날짜 창·일정 변경(stale)·3회 실패·EDF·불가능·호출 실패 |
| `stage3-timer-replan.mjs` | 타이머(1분 미만 버림·새로고침 유지)·재계획 요청 내용·직접 수정·기록 지우기 |
| `accounts-flow.mjs` | 마감일 옮기기·삭제/되돌리기·다시 생성·비회원 유지·가입 승계·자동 저장·로그아웃·로그인·탈퇴 |
| `persistence.mjs` | 순공부 기록 유지 7가지 (비회원 3: 측정 중 새로고침 · 측정 중 브라우저 재실행 · 정지 직후 재실행 / 가입 시 기록 승계 1 / 회원 3: 시작 직후 재실행 · 정지 직후 재실행 · 일정 편집 직후 탭 닫기) (멘토 피드백 3). 회원 쪽은 새로고침보다 엄격한 브라우저 재실행·탭 닫기로 확인 |
| `save-timing.mjs` | 회원 저장 시점 (멘토 피드백): **창을 닫지 않은 채** 타이머 시작·정지 직후 `PUT /api/data` 가 300ms 안에 나가는지(고치기 전 611ms), 일정 편집은 0.6초 묶음인지, 창을 연 채로 서버에 이미 저장됐는지 → **그다음** 브라우저를 닫았다 열어 총 공부 시간·기록 개수 일치. 창 종료 시 마지막 저장(pagehide)과 분리해 확인. 실패하면 종료 코드 1 |
| `robustness.mjs` | 새 사용자 날짜·지난 '오늘' 보정·저장 순서(느린 네트워크)·저장 중 로그아웃·계정 전환 뒤 되돌리기 |

```bash
# 1) 서버: mock 모드 + 임시 계정 파일 (실제 계정 파일을 건드리지 않게)
cd server
LLM_MODE=mock ACCOUNT_STORE=/tmp/sp-e2e.json LLM_LOG_FILE=/tmp/sp-e2e-runs.jsonl npm start
# Windows PowerShell: $env:LLM_MODE="mock"; $env:ACCOUNT_STORE="$env:TEMP\sp-e2e.json"; $env:LLM_LOG_FILE="$env:TEMP\sp-e2e-runs.jsonl"; npm start
# (LLM_LOG_FILE: mock 호출 기록이 live 증거 파일 logs/runs.jsonl 에 섞이지 않게)
# 2) 화면 빌드 (서버가 3001 에서 함께 제공)
cd ../client && npm run build
# 3) 점검 (Chrome 위치가 다르면 CHROME_PATH 지정)
cd e2e && npm install
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run all
# Windows: $env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; npm run all
```

주의: `accounts-flow` 와 `robustness` 는 같은 이메일로 가입하므로, 다시 돌릴 때는 서버를 껐다 켜고 임시 계정 파일을 지운다.
스크린샷은 운영체제 임시 폴더(OUT 로 변경 가능)에 저장된다. mock 응답 화면이므로 실험 수치로 쓰지 않는다.

## README 화면 다시 찍기

`capture-readme.mjs` 는 README·보고서에 쓰는 화면을 `docs/images/` 에 저장한다 (위와 같이 서버를 켜고 화면을 빌드한 뒤).

```bash
cd client/e2e && npm run capture                      # mock(retry-pass: 1차 위반 → 2차 통과) 화면 8장
SCENARIO=none npm run capture                         # 서버를 live/replay 로 켰을 때: mock 시나리오를 고르지 않고 실제 응답으로
# Windows: $env:SCENARIO="none"; npm run capture
```

추가 화면(문장 입력·목록·우선순위 근거·날짜 창·사전 검사 불가능·호출 실패·로그인 창, `docs/images/11~17-*.png`)은 `npm run capture:extra` 로 찍는다. 샘플 문장의 날짜가 데모 기준일(2026-11-24)에 맞도록 브라우저 날짜를 그날로 맞춘 뒤 캡처한다.

| 환경 변수 | 뜻 |
|---|---|
| `SCENARIO` | mock 시나리오 (기본 `retry-pass`, `none` = 고르지 않음) |
| `ONLY` | 일부만: `ONLY=04-verify-detail,05-attempt1-violation` |
| `OUT` · `PREFIX` · `SCALE` | 저장 폴더 · 파일 이름 앞말 · 화면 배율(2 = 선명하게) |

개선 전후 비교 그림(`docs/images/compare-*.png`)은 12/3 피드백 반영 **전** 코드를 따로 빌드해 같은 스크립트(`PREFIX=before-`)로 찍고 나란히 붙인 것이다.

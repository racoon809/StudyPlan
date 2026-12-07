# 출처 및 AI 활용 범위

스터디 플랜 (StudyPlan)

공고 06 유의사항: "외부 자료나 코드를 활용한 경우 출처를 표시하고, AI 활용 범위를 명확히 밝혀야 합니다."

## 1. AI 활용 범위

| 단계 | AI 도구 | AI가 한 일 | 본인이 한 일 |
|---|---|---|---|
| 주제 선정·기획 | Claude | 주제 후보 분석, A+ 전략 정리 | 주제를 AI 학습 일정·과제 관리로 정했고, AI 정리안 중 "판단은 AI, 판정은 코드"를 프로젝트 원칙으로 삼았습니다 |
| 설계 (Step 1) | Claude | 폴더 구조·스키마·API·검증 규칙 초안, 선택지 제시 | 선택지 A·B·C 를 골랐습니다 (A=Gemini 무료 등급, B=우선순위·계획 호출 분리, C=마감 전날까지·0.5시간 단위). llm.js 에 mock 모드와 runs.jsonl 자동 기록을 넣도록 요구했습니다 (LOG-001) |
| 설계 문서화 | Claude | 기능 정의서·구성도·일정 초안, PDF 생성 | 멘토 피드백(구현 전 문서화·실패 처리·핵심 흐름·대안 검토)을 반영하도록 요청하고, 정리본을 멘토께 보내 "구현·테스트로" 피드백을 받아 작업 방식을 바꿨습니다 (LOG-005) |
| 구현 (2A~2E) | Claude | 코드·테스트 초안 작성, 실행·디버깅 | 단계마다 범위를 정해 지시했고, 코드블록 응답 처리는 7-b(allowFence)를 골랐습니다 (LOG-012). 마감이 오늘인 과제는 입력 오류가 아니라 INFEASIBLE 로 분류했습니다 (LOG-011) |
| 검증 | Claude | 테스트 작성, 변이 테스트, 헤드리스 브라우저 확인 | 테스트 51개가 첫 실행에 다 통과한 뒤 변이 테스트로 테스트가 버그를 잡는지 확인했습니다 (LOG-009). AI의 "해가 반드시 있다" 설명은 그대로 믿지 않고 테스트로 확인하기로 했습니다 (LOG-006·010, 멘토 요청) |
| 화면 개편·계정 (멘토 목업 이후) | Claude | 캘린더 중심 화면, 타이머·재계획, iOS 스타일·다크 모드, 계정·승계 API 코드·테스트 초안 | 멘토 목업·기능 우선순위표를 기준으로 단계 순서를 정했고, "가짜 숫자 금지·기존 /api/plan 과 검증 루프 재사용"을 조건으로 걸었습니다. 다크 모드와 비회원→회원 승계를 요구했습니다 (LOG-028~033) |
| 멘토 피드백 반영·최종 점검 (LOG-035~038) | Claude | 가독성·시작 안내·기록 유지·점진적 공개 수정, 브라우저 재현 시험, 문서 수치 대조·정정, 푸시 점검 도구, 모델 지원 종료 공지 조사 | 재피드백 반영 범위를 "새 기능 없이 미세 조정만"으로 정했고, "테스트 실패·빌드 오류·화면 깨짐·문서 모순이 있을 때만 고친다"는 동결 기준을 세웠습니다 (LOG-036·037) |
| 멘토 최종 수정 피드백·제출본 마감 (LOG-039·040) | Claude | 달력 문구, 저장 지연 버그 수정·브라우저 시험(save-timing), 대비 기준 교정·색 조정, 실험 스크립트 경로·집계(재요청 N/M·호출 오류 분리), 시도 간 이동 표시, '내 판단' 칸 가이드 표시, 문서 대조 | 멘토 최종 수정 피드백을 정리해 수정 범위를 정했습니다 (LOG-039) |
| GitHub 보고서형 제출본 정리 (LOG-041, 12/4 발표 취소 안내 후) | Claude | README 보고서형 재구성·구성도, 실험 보고서 틀(결과 칸·원인 확인 표), 시연 영상 구성안, 실행 가이드·Windows 체크리스트, '내 판단' 작성 틀·40곳 목록, 제출 체크리스트, README 화면 캡처 스크립트·mock 화면·개선 전후 비교 그림, 12/4 빈칸 문구(미실행·미확인)와 README 9절 결정 요약 정리 | 발표 취소 뒤 멘토 피드백 4가지를 정리했고, "새 기능·디자인 수정 금지"와 "live 는 실행하지 않은 사실 그대로"를 조건으로 정했습니다 (LOG-041) |
| 시연영상 제작 (12/4, LOG-041) · 최종 보고서 정리 (12/6, LOG-042) | Claude | 시연영상 촬영·구성 지원(화면 조작 진행, 장면 순서 정리, 단계별 자막, 영상 인코딩), README 13절 보고서 서식 정리·주소와 링크 반영(본문은 제가 작성한 최종 원고), report.html 동기화, 웹 보고서 페이지 `report.html`(12/6 LOG-043 에서 삭제)·GitHub Pages용 진입 페이지(`index.html`, 12/6 `StudyPlan.html` 로 이름 변경)·`.nojekyll` 작성 | 직접 녹화하던 중 버튼을 잘못 눌러 흐름이 끊겨 촬영·구성을 Claude 에 맡기기로 했습니다. 영상은 mock 고정 응답 화면이라는 점을 화면 표시와 자막으로 밝히고 실험 수치로 쓰지 않는다는 조건을 정했으며, 장면 순서는 demo-video.md 구성안을 따르게 했습니다 |
| 정적 시연판 (12/6, LOG-042) | Claude | `client/static-demo/`(브라우저용 mock-api·LLM 대체·내장 시뮬레이션·진입점), `client/vite.site.config.js`, `client/scripts/inline-site.mjs`(단일 HTML), 빌드 결과 `site/index.html`, 루트 `demo.html`, 시연판 캡처 `docs/images/10-static-demo.png` 작성과 브라우저 점검 | 교수님이 서버·API 키 없이 화면을 직접 조작해 볼 수 있어야 한다는 요구를 정했고, 실제 Gemini 를 부르지 않고 mock 고정 응답임을 화면에 항상 표시한다는 조건을 정했습니다. 구성 방식(정적 사이트 + 브라우저 안 mock API)은 같은 과목에서 공개된 다른 프로젝트(same-day-diary)의 GitHub Pages 시연판 구조를 참고했고, 코드는 가져오지 않았습니다 |
| 최종 발표 대체 정리·`report.html` 삭제 (12/6, LOG-043) | Claude | README 상단 '최종 발표 대체 요약' 표와 10.5절(프롬프트 규칙 원문, 코드가 만든 재요청 문장, reasonCheck 대조 결과, 개발용 AI 제안 검증 4건) 정리, `report.html` 삭제에 따른 README·`StudyPlan.html`·`demo.html`·정적 시연판 안내 띠 링크·docs 정리, 정적 시연판 다시 빌드(안내 띠 링크 외 변경 없음) | 보강주로 대면 발표가 진행되지 않는 안내에 맞춰 발표 요소를 README 에 담고 `report.html` 을 지우기로 정했습니다. 앱 코드·화면·검증 수치는 바꾸지 않고, live 결과는 추정하지 않는다는 조건을 걸었습니다 |
| 서비스 기능 ①②③ | Gemini API | 일정 구조화, 우선순위·근거, 일자별 계획 | — |
| 실험 | Gemini API | v1~v4 프롬프트별 계획 생성 (live) | 미실행 — live 실험은 아직 돌리지 않았습니다 |
| 기록·발표 | Claude | ai-log 사실 정리, 발표 구성 초안(대면 발표가 진행되지 않아 `docs/archive/` 에 보관), README 상단 '최종 발표 대체 요약'·10.5절 정리(12/6, LOG-043 — 저장소 코드·기록에 있는 문장과 코드 실행 결과만 옮김), '내 판단' 40곳 초안 작성 (ai-log 에 기록된 사실·수치·결정 사항만 사용, 새 수치나 기록에 없는 결과는 넣지 않음). 그중 LOG-001~008 을 뺀 나머지 32곳은 Claude 문장 그대로 | '내 판단'에 담긴 결정 자체(위 행들의 선택·기준). LOG-001~008 의 '내 판단' 8곳은 AI가 정리한 초안을 바탕으로 제가 직접 고쳐 썼습니다 |

오른쪽 칸에는 제가 직접 결정한 것(선택지 중 고른 것, 멘토 피드백을 어떻게 반영할지, 지킬 조건)을 적었습니다. AI가 한 일은 줄여 적지 않았습니다. 이 표의 문장 정리에는 Claude 를 썼습니다. 작성 당시 README 9절(현재 README 10.3절에 해당하는 내용)과 '내 판단' LOG-001~008 의 8곳은 AI가 정리한 초안을 바탕으로 제가 직접 고쳐 썼습니다.

- 서비스 내 AI: Google Gemini API (`server/src/services/llm.js`, 모델명은 `.env` 의 `GEMINI_MODEL`)
- 개발용 AI: Anthropic Claude (대화형)
- AI 협업 기록: [ai-log.md](ai-log.md)

## 2. 외부 라이브러리 (npm)

| 패키지 | 버전 | 라이선스 | 용도 |
|---|---|---|---|
| express | 4.22.3 | MIT | 서버 API |
| dayjs | 1.11.23 | MIT | 날짜 계산 (엄격 파싱) |
| dotenv | 16.6.1 | BSD-2-Clause | .env 읽기 |
| react / react-dom | 19.3.1 | MIT | 화면 |
| vite | 8.3.8 | MIT | 화면 개발 서버·빌드 |
| @vitejs/plugin-react | 6.3.0 | MIT | Vite React 지원 |
| puppeteer-core (선택, `client/e2e/` 만) | 23.11.1 | Apache-2.0 | 브라우저 흐름 점검 스크립트 (제출 실행에는 필요 없음) |

테스트는 Node.js 내장 `node:test` 사용 (외부 테스트 라이브러리 없음).

## 3. 알고리즘·기법 출처

| 사용처 | 내용 | 출처 |
|---|---|---|
| `scheduler/edf.js` | EDF(Earliest Deadline First, 마감이 빠른 것부터 처리) 스케줄링 | 실시간 스케줄링의 표준 기법. C. L. Liu, J. W. Layland, "Scheduling Algorithms for Multiprogramming in a Hard-Real-Time Environment", *Journal of the ACM* 20(1), 1973 |
| `validator/validate.js` 사전 검사 | 마감일별 누적 수요 ≤ 누적 가용 시간 검사 | EDF 가 성공하는 조건을 이 프로젝트 규칙(마감 전날까지, 0.5시간 단위)에 맞춰 적용. 성립 여부는 `test/edf.test.js` 완전 탐색 비교로 검증 (증명 아님) |
| `accounts/password.js` | scrypt 비밀번호 해시 (Node 내장 `crypto.scrypt`, N=16384, r=8, p=1) | C. Percival, "Stronger Key Derivation via Sequential Memory-Hard Functions", 2009 / RFC 7914. 매개변수는 Node.js 기본값 |
| `accounts/session.js` | 세션 쿠키 HttpOnly·SameSite=Strict | OWASP Session Management Cheat Sheet (일반 권고) |
| `client/scripts/contrast.py` | 글자 대비 계산 (상대 휘도) | W3C WCAG 2.1, 1.4.3 Contrast (Minimum) |
| `client/src/styles.css` | 색 값 | Apple Human Interface Guidelines 의 iOS 시스템 색을 참고해 대비가 맞게 조정 (그대로 복사 아님) |
| `test/helpers.js` | mulberry32 의사난수 생성기 (테스트 재현용) | Tommy Ettinger 가 공개한 퍼블릭 도메인 알고리즘 |
| `client/static-demo/`, `site/` | 정적 사이트에서 서버 API 를 브라우저 안에서 대신 처리하는 시연판 구성 방식 | 같은 과목에서 공개된 다른 프로젝트(same-day-diary)의 GitHub Pages 시연판 구조를 참고. 코드는 가져오지 않고 새로 작성 (1절 "정적 시연판" 행) |

## 4. 데이터

`data/` 의 과제 일정은 시연용으로 직접 만든 가상 데이터다. 외부 데이터셋은 쓰지 않았다.

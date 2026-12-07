# 제출 체크리스트 (GitHub 보고서형 제출)

스터디 플랜 (StudyPlan)

보강주로 대면 최종 발표가 진행되지 않아 **GitHub 저장소만으로** 평가받는다(12/4 발표 취소 안내 → 12/6 현재 사실 확인). 발표 자료 대신 공고 02 의 발표 요소를 README 상단 '최종 발표 대체 요약'과 10.5절에 담았다. 교수님은 저장소 첫 화면(기본 브랜치의 README)부터 본다. 별도 HTML 보고서(`report.html`)는 12/6 삭제했다.

제출 형식·마감: [ ] LMS 공지에서 제출 방법(저장소 링크 / ZIP)과 마감 일시를 확인했다

## 1. 직접 채울 곳 총정리

모든 칸은 `〈기입` (README·보고서), `작성 필요 - 가이드` / `〔초안` (ai-log) 표시로 찾을 수 있다.

```powershell
Select-String -Path README.md,docs\*.md -Pattern "〈기입" -Encoding UTF8          # 실측값·링크·확인 결과 칸
(Select-String -Path docs\ai-log.md -Pattern "작성 필요 - [가]이드" -Encoding UTF8).Count   # '내 판단' 가이드 칸 (지금 0)
(Select-String -Path docs\ai-log.md -Pattern "〔[초]안" -Encoding UTF8).Count              # '내 판단' 초안 표시 (지금 0)
```

| 순서 | 할 일 | 파일 · 위치 | 근거 자료 |
|---|---|---|---|
| 1 | **live 실험** 실행 → 결과 기입 | `docs/experiment-report.md` 0·3·4-3절, `README.md` 8.4절 표, `docs/ai-log.md` LOG-002·016·023·(024) 사실 칸과 날짜순 색인 `2026-11-__` 줄, ai-log 0장 버전표 통과율, 0-1 오류 목록 E-05~ | `experiments/live-r5/summary.md`·`examples.md`, `logs/runs.jsonl` |
| 2 | **모델 ID 확정** | ai-log LOG-038 결정 사항, experiment-report 2절 | AI Studio, `experiments/live-r5/config.json` |
| 3 | **원인 분석·고찰** | experiment-report 4-3절, README 8절 | experiment-report 4-2절 표 |
| 4 | **'내 판단' 40곳** | `docs/ai-log.md` | 각 LOG 의 기록된 사실 |
| 5 | **내가 정한 것 요약 3~5줄** | README 10.3절 | ai-log '내 판단' |
| 6 | **본인이 한 일** | `docs/SOURCES.md` 1절 오른쪽 칸 | 실제로 한 일만 |
| 7 | **시연 영상** 촬영·업로드 → 링크 | README 맨 위 표 "시연영상" 칸, 4절 | [demo-video.md](demo-video.md) |
| 8 | **live 캡처** (선택: mock 캡처를 live 로 교체, `live-case.png` 추가) | `docs/images/`, README 4.4절 안내 줄, experiment-report 3-5절 | demo-video.md 4절 |
| 9 | **Windows·다른 환경 실행 확인** | README 7.1절 표·11.5절, `docs/run-guide.md` 2·3절 | 직접 실행 |
| 10 | 제출 형식·마감 확인 | 이 문서 맨 위 | LMS |

모두 채운 뒤 `〈기입` 검색 결과는 **이 문서의 설명 줄만** 남아야 한다 (README·보고서에는 0).

지금 상태 (2026-12-04): README·보고서의 빈칸은 모두 채웠다. 아직 못 한 일은 "미실행 / 미확인"이라고 그대로 적었다. 남은 일은 아래와 같다.

- 1·2·3·8번 (live 실험, 모델 ID, 고찰, live 캡처): **미실행**. 하게 되면 "미실행"이라고 적은 칸을 결과로 바꾼다
- 7번 영상: mock 고정 응답 화면 기반 영상을 `docs/media/studyplan-demo-mock.mp4` 로 넣었다 (live 영상은 없음)
- 4·5·6번: '내 판단' 40곳, README 10.3절, SOURCES "본인이 한 일" 모두 채웠다 (문장 작성에 AI 를 쓴 범위는 SOURCES 1절)
- 9번: Linux 새 폴더 확인은 끝났다 (run-guide 3절). Windows 는 **미확인**
- 10번: 위 체크 칸

## 2. 제출물 점검표 (공고 기준)

| 공고 요구 | 저장소 위치 | 확인 |
|---|---|---|
| 프로젝트 결과물 (실행 가능) | 저장소 전체, README 6절 | [ ] 새 폴더에 받아 README 대로 실행됨 (run-guide 3절) [ ] 108 · 33 통과 |
| AI 협업 기록 (프롬프트·주요 응답·적용 결과·수정 내역, 시간순) | `docs/ai-log.md` | [ ] '내 판단' 40곳 작성 [ ] live LOG 작성 [ ] 날짜순 색인 완성 |
| (기록의 근거) | `logs/runs.jsonl`, `experiments/live-r5/` | [ ] ai-log 의 runId 로 원문을 찾을 수 있음 |
| AI 활용 범위 명시 | `docs/SOURCES.md` 1절, README 10절 | [ ] "본인이 한 일" 칸 |
| 외부 자료·코드 출처 | `docs/SOURCES.md` 2·3절 | [ ] 새로 쓴 자료가 있으면 추가 |
| 진행 과정·의사결정·결과와 한계 | README 7·8·10·11절, experiment-report | [ ] 결과가 예상과 달라도 그대로 |
| 시연 | README 4절 시연영상·실행화면, 5.4절 정적 시연판(`site/index.html`) | [ ] 정적 시연판이 로그인 없이 열리고 Pages 주소의 영상이 재생됨 (4절 7번) |
| 발표 내용 (대면 발표 대체) | README 상단 '최종 발표 대체 요약', 10.5절 | [ ] 6개 요소의 링크가 해당 절로 이동함 |
| 1인 프로젝트 | — | [ ] 공동 제작 없음 |

## 3. GitHub 첫 화면 다듬기 (웹에서)

- 저장소 오른쪽 **About** → Description 예: `AI가 짜고 코드가 검사하는 학습 계획 — LLM 계획 검증·재요청 루프 (인공지능활용실습 개인 텀프로젝트)` · Topics 예: `llm` `gemini` `validation` `react` `express`
- [ ] 저장소가 **Public** 인지, 또는 교수님 계정에 접근 권한이 있는지 확인했다
- 최종본이 **기본 브랜치(main)** 에 있어야 첫 화면에 보인다 (4절 6번)
- About 오른쪽 톱니 → Website 칸에 `https://racoon809.github.io/studyplan/site/` 를 넣으면 저장소 첫 화면에서 정적 시연판으로 바로 갈 수 있다 (4절 7번 뒤)

## 4. 푸시 절차 (Windows PowerShell, 저장소 맨 위에서)

순서를 지키는 이유: ① 줄바꿈만 바뀐 변경을 내용 변경과 섞으면 diff 를 읽을 수 없다 ② live 증거는 실측 직후 원본 그대로 남긴다 ③ 점검 도구는 **커밋 전과 푸시 직전**에 돌린다.

**언제 하나**: 1·2번은 이 제출본을 내 저장소에 적용한 **직후(live 실행 전)**, 3~6번은 live 실측과 문서 기입이 끝난 뒤. 1번을 늦게 하면 `git add -A` 가 live 증거·기입한 문서까지 한 커밋에 섞는다.

| 순서 | 할 일 | 명령 (PowerShell) | 확인 |
|---|---|---|---|
| 1 | 제출본 커밋 (작업 브랜치) | `git switch -c final-submission` → `node tools\check-before-push.mjs` → `git add -A` → `git commit -m "docs: GitHub 보고서형 제출본 정리"` | `git status` 깨끗함. 이미 live 를 돌렸다면 `git add -A -- . ':!logs' ':!experiments/live-r5'` 로 증거를 빼고 커밋 (3번에서 따로) |
| 2 | `.gitattributes`(LF 고정) 줄바꿈 정리를 **따로** 커밋 | `git add --renormalize .` → `git status` → `git commit -m "chore: 줄바꿈 LF 정리"` | 줄바꿈만 바뀐 파일만 보여야 함. 바뀐 게 없으면 "nothing to commit" 이 정상 |
| 3 | live 실측 증거 커밋 (rows.jsonl 은 손대지 않음) | `git add logs/runs.jsonl logs/cache experiments/live-r5` → `git diff --cached --stat` → `git commit -m "data: live-r5 실측 결과와 호출 원본"` | `logs/runs.jsonl` = 이 PC 에서 서버·실험을 돌린 **모든 호출(mock 포함)** 의 프롬프트·응답 원문. API 키는 기록하지 않는다(`server/src/services/llm.js`). 단, **화면에 입력한 과제 문장은 그대로 남으므로** 개인 일정을 넣어 본 적이 있으면 커밋 전에 열어 확인 |
| 4 | 실측값·'내 판단'·영상 링크·캡처 기입 커밋 | `git add README.md docs` → `git commit -m "docs: live 실측값·내 판단·시연 영상 기입"` | 1절 검색 결과 0 |
| 5 | 푸시 직전 점검 (지금 파일 + 지난 커밋 전체) | 아래 "5번 명령" 두 줄 | 첫 줄 "문제 없음", 둘째 줄 **아무것도 출력 안 됨**일 때만 다음 단계 |
| 6 | 기본 브랜치에 반영 후 푸시 | `git remote -v` → `git switch main` → `git merge --ff-only final-submission` → `git push origin main` | GitHub 첫 화면에 새 README·그림이 보이고 `.env`·`server/storage/` 가 없음. 기본 브랜치 이름이 `master` 등이면 그 이름으로. 바로 합치기가 안 되면(`--ff-only` 실패) GitHub 에서 작업 브랜치를 올려 Pull Request 로 합친다 |
| 7 | GitHub Pages 켜기와 확인 | 저장소 Settings → Pages → Source "Deploy from a branch" → Branch `main` / `/(root)` → Save. Actions 탭의 "pages build and deployment" 가 초록으로 끝날 때까지 1~3분 기다림 | 시크릿 창에서 `https://racoon809.github.io/studyplan/StudyPlan.html` → 정적 시연판 `site/index.html` 로 넘어감(루트 `index.html` 이 없으므로 `https://racoon809.github.io/studyplan/` 만으로는 열리지 않는 것이 정상), `https://racoon809.github.io/studyplan/docs/media/studyplan-demo-mock.mp4` 영상 재생, 시연판 상단 안내 띠의 README·시연영상 링크가 열림. `https://racoon809.github.io/studyplan/site/` 정적 시연판(또는 `/demo.html`)에서 데모 과제 → AI 학습 계획 생성 → "1차 위반 3 → 재요청 → 2차 통과" 확인. 저장소가 Public 이어야 무료 계정에서 Pages 가 켜진다 |

5번 명령 (복사해서 그대로 실행):

```powershell
node tools\check-before-push.mjs
git log -p --all | Select-String -Pattern 'AIza[0-9A-Za-z_-]{35}|sk-ant-[A-Za-z0-9_-]{20,}|scrypt\$[0-9]+\$'
```

```bash
# macOS·Linux
node tools/check-before-push.mjs
git log -p --all | grep -E 'AIza[0-9A-Za-z_-]{35}|sk-ant-[A-Za-z0-9_-]{20,}|scrypt\$[0-9]+\$'
```

- **점검 도구는 지금 폴더의 파일만 본다** (지난 커밋 속 옛 버전은 보지 않음). 5번에서 걸린 파일을 `git rm --cached <파일>` 로 빼고 새로 커밋해도, 앞 커밋에 들어 있으면 푸시 때 같이 올라간다 → **푸시 전이면** `git log --oneline` 으로 그 파일이 처음 들어간 커밋을 찾아 `git reset --soft <그 바로 앞 커밋>` → 파일을 `.gitignore`·`git rm --cached` 로 빼고 → 다시 커밋한다
- 키가 한 번이라도 **푸시됐다면** 커밋을 지워도 늦었다고 보고 AI Studio 에서 키를 새로 발급한다
- `.env`·`server/storage/`·`experiments/_mock/`·`node_modules/`·`client/dist/` 는 `.gitignore` 로 빠지므로 `git status` 에 나오지 않는 것이 정상이다

## 5. 제출 후 코드·문서를 더 고칠 때

| 순서 | 할 일 | 확인 |
|---|---|---|
| 1 | 고칠 내용을 ai-log 에 새 LOG(043~)로 **사실만** 적는다 | 날짜순 색인 줄도 추가 |
| 2 | 코드를 고쳤으면 `cd server; npm test` · `cd ..\client; npm test` | 108 · 33 모두 통과 (테스트를 더했으면 늘어난 수) |
| 3 | 화면 색을 바꿨으면 `py scripts\contrast.py` (client 폴더) | "총 56쌍 중 부족 0 건" |
| 4 | 화면 동작을 바꿨으면 `npm run build` → `cd e2e; $env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; npm run all` | 6종 통과, 화면 오류 0 |
| 5 | 화면이 바뀌었으면 README 그림 다시 찍기: `npm run capture` (client/e2e) | `docs/images/` 갱신 |
| 6 | 프롬프트·모델을 바꿨으면 live 실험을 **새 이름으로** 다시 | 이전 결과와 섞지 않는다 |
| 7 | 수치가 바뀌면 같은 값이 적힌 곳을 함께 고친다: README 7.1절 · finish-audit 0절 · ai-log 새 LOG | 아래 명령으로 옛 값 확인 (날짜가 붙은 과거 기록 줄은 그대로) |
| 8 | 커밋을 코드와 문서로 나눠서 → 4절 5·6번 | 점검 "문제 없음", 기록 검색 출력 없음 |

```powershell
Select-String -Path README.md,docs\*.md -Pattern '108|33개|56쌍' -Encoding UTF8
```

## 6. ZIP 으로도 내야 할 때

커밋한 파일만 깔끔하게 묶는다 (`.env`·`node_modules`·`server/storage` 는 커밋되지 않으므로 자동으로 빠진다):

```powershell
git archive -o 243441_서승하_studyplan.zip HEAD
```

- 넣어야 할 것: `logs/runs.jsonl`·`logs/cache/`·`experiments/live-r5/` (3번에서 커밋했으면 들어감)
- 압축을 새 폴더에 풀어 README 6.3·6.4절 대로 한 번 실행해 본다

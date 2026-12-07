# experiments/

**여기에는 live 실행 결과만 둔다.** 보고서(docs/experiment-report.md)·기록(ai-log.md)에 쓰는 숫자는 이 폴더의 live 결과에서만 가져온다.

- `npm run exp -- --mode live ...` → `experiments/<이름>/`
- `--mode mock` 또는 `--mode replay` → 자동으로 `experiments/_mock/<이름>/` 에 저장되고 git 에서 제외된다. 그 실행의 호출 기록도 `_mock/<이름>/runs.jsonl` 에 따로 남아 live 증거(`logs/runs.jsonl`)에 섞이지 않는다.
  - mock: 손으로 쓴 고정 답(server/mocks)이라 실험 결과가 아님
  - replay: 캐시된 같은 답을 재생하므로 독립 표본이 아님

각 실험 폴더: `config.json`(조건·모델) · `rows.jsonl`(1회 = 1줄) · `summary.md`/`summary.csv`(요약) · `examples.md`(위반 사례 + runId)
원문 응답은 `logs/runs.jsonl` 에서 runId 로 찾는다.

## live 실험 프로토콜 (live-r5)

| 항목 | 정한 것 | 코드에서 보장하는 곳 |
|---|---|---|
| 과제 | `data/demo-tasks.json` (5과제, 기준일 11/24 고정) 하나 | `--file` 기본값 |
| 모델 | 실험 시작 때의 `server/.env` `GEMINI_MODEL` 하나. 시연 영상 replay 테이크도 같은 모델 | `config.json` 의 `model`, 각 줄의 `model`. `--resume` 때 모델·입력·모드가 바뀌면 멈춤 |
| 횟수 | 버전(v1~v4)마다 **5회**, 라운드 로빈 (1회차 v1→v4, 2회차 v1→v4 …) | `--runs 5` |
| 변인 통제 | 우선순위는 고정(`data/fixed-priority.json`) → 계획 단계 차이만 측정 | 기본값 (`--live-priority` 를 쓰지 않음) |
| v3 vs v4 | **첫 요청은 같다** (`server/src/prompts/plan.js`: `v4.build = v3`). 재요청 때 v3 는 같은 프롬프트로 다시 뽑고, **v4 만** 검증기가 찾은 위반 문장을 붙여 "어디가 틀렸는지" 알려 준다 | `plan.js`, `shared.js` `feedbackBlock` |
| 재요청 집계 | 버전별 **"초기 오답 N건 중 재요청으로 M건 수정"** + 한도까지 미수정 K건 + 재요청 중 호출 오류 E건 (N = M + K + E) | `summary.md` 1-1장, `server/src/metrics/experimentStats.js` (테스트 3개) |
| 호출 오류 | 한도(429)·네트워크·빈 응답은 **오답·계획 실패와 따로** 센다. 통과율 분모에서 빼고 6장에 회차·단계·"계획 몇 회 뒤"·메시지를 적는다. 429 로 버리고 다시 한 시도도 `discarded` 에 남긴다 | `rows.jsonl` 의 `callError`·`discarded` |
| 있는 그대로 | 예상과 달라도(v1 이 이미 잘 통과, v4 효과가 작음, 오류가 많음) **rows.jsonl 을 고치거나 지우지 않는다.** 실패한 회차도 `--resume` 이 건너뛰므로 그대로 남는다 | — |

### 실행 전 점검 (막히기 쉬운 곳, 2026-12-06 mock·키 없음 상태로 직접 실행해 확인)

1. `server/.env` 에 `GEMINI_API_KEY` 와 `GEMINI_MODEL` 을 넣는다. 모델은 **지원 종료 예고가 없는 모델**을 Google AI Studio 에서 확인해 고른다 (기본값 `gemini-2.5-flash` 는 종료 예고가 있음, ai-log LOG-038). 실험 도중 모델을 바꾸면 `--resume` 이 멈춘다(비교가 섞이지 않게).
2. **연결 확인을 먼저 한다.** `test:llm` 은 `.env` 의 `LLM_MODE` 를 따르므로 `LLM_MODE=live` 로 두거나 명령 앞에 붙인다 (Windows: `$env:LLM_MODE="live"; npm run test:llm`). "호출 실패: GEMINI_API_KEY 가 없습니다", 모델명 오류(400), 권한 오류(403), 한도 초과(429) 가 나오면 실험을 시작하지 않는다.
3. **키 없이 live 로 실행하면** `experiments/<이름>/rows.jsonl` 에 호출 오류(`LLM_ERROR`) 행만 남고, 같은 이름으로 다시 실행하면 "이미 결과가 있습니다"로 멈춘다. 이것은 실험이 아니라 설정 오류이므로 `--name` 을 바꿔(예: `live-smoke2`) 새로 시작하고, 설정 오류 폴더는 보고서에 쓰지 않는다. 커밋 전에 지웠다면 그 사실을 ai-log 에 적는다.
4. 같은 이유로 `logs/runs.jsonl` 에도 호출 오류 줄이 남는다. 호출 오류는 오답과 따로 집계되므로 결과 수치에는 섞이지 않는다.
5. 무료 등급 한도(429)에 걸리면 같은 명령에 `--resume` 을 붙여 다음 날 이어서 실행한다 (모델·입력이 같아야 함).
6. 결과 숫자는 `npm run summarize -- <이름>` 이 만든 `summary.md` 에서 그대로 옮긴다. 예상과 다르게 나와도 고치지 않는다.

### 실행 순서 (server 폴더 · Windows PowerShell 도 같은 명령)

```bash
npm run test:llm                                       # 연결 확인 (live 는 .env 의 LLM_MODE=live)
npm run exp -- --mode live --runs 1 --name live-smoke  # 버전마다 1회: 한도·모델 확인용, 결과 수치로 쓰지 않음
npm run exp -- --mode live --runs 5 --name live-r5     # 본 실험 (20건, 최소 20회 ~ 최대 60회 호출)
npm run exp -- --mode live --runs 5 --name live-r5 --resume   # 한도에 걸려 멈췄다면 다음 날 이어서 (같은 모델로)
npm run summarize -- live-r5                           # summary.md · summary.csv · examples.md
```

- 어느 폴더에서 실행해도 된다 (`node server/scripts/experiment.js …` 도 같은 결과). 폴더 이름에 한글·공백이 있어도 된다. `--file` 은 `demo-tasks.json` 또는 `data\demo-tasks.json` 처럼 경로로 줘도 된다.
- 모의 점검: `npm run exp -- --mode mock --runs 1 --name mock-r1` → `npm run summarize -- mock-r1` (결과는 `_mock/`, 의미 없는 숫자)
  - 재요청 표 확인용: `--mock retry-pass` (1차 위반 → 2차 통과), 호출 오류 분리 확인용: `--mock retry-call-error` (1차 위반 → 재요청 호출 503)

### 결과 기록 템플릿 (live-r5 를 돌린 뒤 승하가 채움, 숫자는 summary.md 에서 그대로 → [docs/experiment-report.md](../docs/experiment-report.md) 3절로 옮김)

```
실험 이름: live-r5     모델: ________________ (config.json)     실행 날짜: 2026-__-__ (resume: ____)
입력: data/demo-tasks.json · 우선순위 고정 · 버전별 5회

[표1] 1차 통과 (검증기 없을 때) / 최종 통과 (검증기 + 재요청)
  v1 ___% (_/_) / ___% (_/_)     v2 ___% (_/_) / ___% (_/_)
  v3 ___% (_/_) / ___% (_/_)     v4 ___% (_/_) / ___% (_/_)

[1-1] 재요청 효과 (summary.md 의 문장을 그대로 옮김)
  v3: 초기 오답 _건 중 재요청으로 _건 수정 (미수정 _건, 재요청 중 호출 오류 _건)
  v4: 초기 오답 _건 중 재요청으로 _건 수정 (미수정 _건, 재요청 중 호출 오류 _건)

[6] 호출 오류: 총 _건 (1차 전 _건, 재요청 중 _건), 429 로 버리고 다시 한 시도 _건
가장 많이 나온 1차 위반: ________ (표2, _/_ 실행)
시연 영상·보고서용 사례 1건: run ________ (examples.md) — "___과제 _h: __/__ → __/__ (이유: ____)"
예상과 달랐던 점 (있는 그대로): ______________________________
```

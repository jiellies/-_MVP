# 탈퇴 연결 (src/withdraw)

주간 레포트의 [탈퇴]를 누르면 열리는 화면이에요 (와이어프레임 4·5·6번).

1. **탈퇴 화면 찾는 중**: 로딩 화면 동안 AI가 그 사이트의 공식 고객센터 안내를 웹 검색해서 탈퇴 화면 주소와 메뉴 순서를 찾아요
2. **찾았어요**: "먼저 확인" 안내 + [탈퇴 화면 열기] (사이트가 새 탭으로 열림 → 로그인하면 회원탈퇴 화면으로 바로 이동)
3. **탈퇴를 마쳤어요**: 탈퇴 기록 저장 → 레포트에 "탈퇴 완료" 표시
4. **탈퇴 확인** (`check.js`): 탈퇴 다음 날부터 레포트를 열면 그 사이트 메일이 또 왔는지 세요
   - 0통 → "탈퇴 후 메일 0통 · 잘 끊겼어요"
   - 1통 이상 → "확인 필요" + [탈퇴] 버튼이 다시 열려요
   - Gmail 로그인 중이면 Gmail에 `from:사이트 after:탈퇴 다음 날`로 물어봐요 (메일 목록만, 본문 X, 하루 한 번)

## 파일

| 파일 | 하는 일 |
|---|---|
| `withdraw.js` | 흐름 화면, 어디로 보낼지 정하기(`resolveTarget`), 탈퇴 기록 저장 |
| `withdraw-urls.js` | 실제 화면으로 확인한 탈퇴 화면 주소 목록 |
| `check.js` | 탈퇴 확인: 탈퇴 후 메일 수 세기, 레포트 행 표시 |
| `withdraw.css` | 스타일 |
| `../../api/find-withdraw.js` | AI 찾기 서버 함수 (Vercel). Claude API + 웹 검색 |
| `../../api/_withdraw-lib.js` | 서버 함수 도우미: 도메인 밖 주소 버리기, AI 답 정리 |

테스트: 저장소 맨 위에서 `node --test talloe-helper-mvp/tests/withdraw.test.js talloe-helper-mvp/tests/check.test.js`

탈퇴 기록(`localStorage` "withdrawRecords")에는 schema.md 5번 필드에 `checkedAt`(마지막으로 센 날)이 더 붙어요.

## 어디로 보내나

| 경우 | 버튼 | 주소 |
|---|---|---|
| 팀이 확인한 주소가 있음 | 탈퇴 화면 열기 | `withdraw-urls.js` 또는 sites의 `withdrawUrl` (AI 안 부름) |
| AI가 찾음 | 탈퇴 화면 열기 + 메뉴 순서 | AI가 찾은 주소 (그 사이트 도메인 안 주소만, 열리는지 확인) |
| AI가 순서만 찾음 | 공식 사이트 열기 + 메뉴 순서 | `homeUrl` |
| 모르는 사이트, AI 실패 | 공식 사이트 열기 / 탈퇴 방법 검색하기 | `homeUrl` 또는 구글 검색 |
| 모르는 사이트 | 탈퇴 방법 검색하기 | "OO 회원탈퇴" 구글 검색 |

## AI 찾기 켜는 법 (배포할 때)

1. Vercel에서 이 레포를 불러오고 **Root Directory를 `talloe-helper-mvp`**로 정해요
2. Settings → Environment Variables에 `ANTHROPIC_API_KEY` 추가 (console.anthropic.com에서 발급. 깃허브에 절대 올리지 않기)
3. 배포하면 `/api/find-withdraw`가 생기고, 레포트의 [탈퇴]가 자동으로 AI 찾기를 써요
- 파일을 더블클릭으로 열거나 서버가 없으면 AI 찾기는 건너뛰고 공식 사이트로 보내요
- AI에는 사이트 이름과 도메인만 보내요. 메일 내용이나 로그인 정보는 보내지 않아요
- 찾은 결과는 브라우저에 30일 저장돼서, 같은 사이트는 두 번째부터 바로 나와요

## AI가 틀릴 때 (팀이 고정하기)

AI가 찾은 주소가 틀렸으면 아래처럼 팀이 확인한 주소를 넣어요. 그러면 AI 대신 이 주소를 써요.

1. 그 사이트에 로그인해서 실제 회원탈퇴 화면까지 들어가요 (탈퇴 버튼은 누르지 않기)
2. 주소창 주소를 복사해서 `withdraw-urls.js`에 도메인을 열쇠로 넣고, `verifiedAt`에 오늘 날짜를 적어요
3. 블로그 안내는 틀릴 수 있어요. 쿠팡은 안내글과 실제 위치가 달랐어요

지금 팀이 확인한 곳: 쿠팡 (2026-12-11)

## 레포트 쪽에서 바꾼 것

- `src/report/index.html`: withdraw 파일을 불러오고 `window.ReportHooks = { onWithdraw: WithdrawFlow.open }` 연결, 레포트를 그린 뒤 `WithdrawCheck.run()`
- `src/report/render.js`: 탈퇴한 사이트 행의 배지·설명을 `WithdrawCheck.describe()`로 그려요 ("탈퇴 완료" / "확인 필요")
- 맨 앞 `index.html`: 배포 주소로 들어오면 로그인 화면으로 보내요

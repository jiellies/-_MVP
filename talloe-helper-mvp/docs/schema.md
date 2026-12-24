# 데이터 Schema

> 담당: 은조 · 코드 정본: `src/shared/types.js`
> 이 문서와 `types.js`는 항상 같아야 해요. 모양을 바꾸면 둘 다 고치고, PR에서 팀원 2명 모두 리뷰를 받아요.

MVP는 서버와 데이터베이스 없이 동작해요.
- 사이트 정보: `src/shared/sites.json` (팀이 직접 확인해서 채움)
- 주간 레포트: 로그인할 때마다 Gmail에서 새로 계산
- 탈퇴 기록: 브라우저 `localStorage` (`withdrawRecords`)
- 탈퇴 필요 없음 기록: 브라우저 `localStorage` (`keepSites`)

## 1. Site — 사이트 정보 (`sites.json`)

| 필드 | 형식 | 설명 | 예시 |
|---|---|---|---|
| id | 문자열 | 영어 소문자 고유 이름 | `coupang` |
| name | 문자열 | 화면에 보이는 이름 | `쿠팡` |
| domains | 문자열 배열 | 메일 보낸 주소와 맞춰 볼 도메인 | `["coupang.com"]` |
| homeUrl | 주소 | 공식 사이트 | `https://www.coupang.com` |
| withdrawUrl | 주소 또는 null | 로그인 후 바로 열리는 회원탈퇴 화면. 모르면 null | `https://login.coupang.com/login/secession.pang` |
| verifiedAt | 날짜 또는 null | withdrawUrl을 실제 화면으로 확인한 날 | `2026-12-11` |
| beforeWithdraw | 문자열 | 탈퇴 전에 알아둘 것. 없으면 `""` | `와우 멤버십은 먼저 해지해야 해요.` |
| breach | 객체 또는 null | 유출 이력 `{date, summary}` | `{"date":"2025-11","summary":"…"}` |
| holds | 배열 | 사이트가 가진 내 정보: 주소, 결제수단, 연락처, 생년월일 | `["주소","결제수단"]` |

**withdrawUrl 채우는 규칙**: 블로그 안내는 틀릴 수 있어요(쿠팡이 그랬어요). 반드시 로그인해서 실제 탈퇴 화면까지 들어가 주소창 주소를 복사하고, `verifiedAt`에 그 날짜를 적어요. 탈퇴 버튼은 누르지 않아요.

## 2. WeeklyReport — 주간 레포트

| 필드 | 형식 | 설명 |
|---|---|---|
| weekStart | 날짜 | 그 주 월요일 |
| totalMails | 숫자 | 받은 메일 수 |
| senderCount | 숫자 | 메일 보낸 사이트 수 |
| unusedMailCount | 숫자 | 6개월 넘게 이용 기록 없는 사이트에서 온 메일 수 |
| sites | SiteStat 배열 | mailCount 많은 순 |

## 3. SiteStat — 레포트의 사이트 한 줄

| 필드 | 형식 | 설명 |
|---|---|---|
| domain | 문자열 | 메일 보낸 도메인 (하위 도메인은 합침: `email.coupang.com` → `coupang.com`) |
| siteId | 문자열 또는 null | sites.json에 있으면 id |
| name | 문자열 | sites.json의 name, 없으면 domain |
| mailCount | 숫자 | 이번 주 받은 메일 수 |
| promoCount | 숫자 | 그중 광고 메일 수 (Gmail 프로모션 라벨) |
| lastWeekCount | 숫자 | 지난주 메일 수 |
| lastActivityAt | 날짜 또는 null | 광고가 아닌 메일(주문, 로그인 알림 등)이 마지막으로 온 날. 1년 안에 없으면 null |

## 4. RiskResult — 위험도

`level`: `high`(탈퇴 권장) · `mid`(정리 권장) · `low`(위험 낮음), `reasons`: 화면에 보일 이유 목록

**위험도 계산** (`src/report/risk.js`)

| 조건 | 점수 |
|---|---|
| 유출 이력 있음 (breach) | +3 |
| 이용 기록 없음 12개월 이상 (또는 기록 없음) | +2 |
| 이용 기록 없음 6~11개월 | +1 |
| 주소나 결제수단을 가짐 | +1 |

합계 4점 이상 → high, 2~3점 → mid, 0~1점 → low

## 5. WithdrawRecord — 탈퇴 기록 (`localStorage: withdrawRecords`)

| 필드 | 형식 | 설명 |
|---|---|---|
| siteId | 문자열 | 사이트 id (없으면 도메인) |
| domain | 문자열 | 도메인 |
| withdrawnAt | 날짜 | 사용자가 "탈퇴를 마쳤어요"를 누른 날 |
| mailsBefore | 숫자 | 탈퇴한 주의 메일 수 |
| mailsAfter | 숫자 또는 null | 다음 주 레포트의 메일 수. 아직 모르면 null |

## 6. KeepRecord — 탈퇴 필요 없음 기록 (`localStorage: keepSites`)

자주 쓰는 사이트라서 사용자가 [탈퇴 필요 없음]을 누른 곳이에요. 레포트 목록과 위험도 숫자에서 빠져요.

| 필드 | 형식 | 설명 |
|---|---|---|
| siteId | 문자열 | 사이트 id (없으면 도메인) |
| domain | 문자열 | 도메인 |
| keptAt | 날짜 | 사용자가 [탈퇴 필요 없음]을 누른 날 |

## 7. TrackEvent — 사용 기록 (`/api/track` → 구글 시트 events 탭)

팀이 지표를 세려고 모으는 익명 기록이에요. 보내는 코드: `src/shared/track.js`, 설정: `docs/track-setup.md`

| 필드 | 형식 | 설명 |
|---|---|---|
| event | 문자열 | `visit` 화면 열기 / `mail_connected` Gmail 연동 후 실제 레포트 / `withdraw_click` 탈퇴 화면 열기 / `withdraw_done` 탈퇴 완료 / `route_feedback` 경로 맞았는지 / `withdraw_undo` 탈퇴 완료 되돌림 |
| at | 날짜시각 | 기록 시각 (UTC) |
| anonId | 문자열 | 브라우저에서 만든 무작위 번호. 이메일·이름과 연결되지 않음 |
| page | 문자열 | `login` / `report` |
| sample | 참/거짓 | 샘플 데이터로 본 방문이면 true |
| domain | 문자열 | 탈퇴 관련 이벤트의 사이트 도메인 |
| kind | 문자열 | 안내 종류: `direct` 확인된 주소 / `ai` AI가 찾은 주소 / `home` 공식 사이트 / `search` 검색 |
| via | 문자열 | 누른 곳: `button` 안내 화면 버튼 / `return_popup` 돌아왔을 때 묻는 화면 / `done_screen`·`report_row` 되돌리기 |
| result | 문자열 | `route_feedback`의 답: `ok` 안내대로 됨 / 달랐던 이유 `wrong_page` 엉뚱한 화면 · `no_button` 버튼 못 찾음 · `blocked` 로그인·본인인증 막힘 · `app_only` 앱에서만 |
| url | 문자열 | 안내한 탈퇴 화면 주소 (https만). AI 주소에 `ok`가 쌓이면 확인된 주소 후보 |

## 개인정보 원칙

- Gmail 권한은 `gmail.readonly` 하나, 읽는 것은 보낸 사람·날짜·라벨뿐 (본문 X)
- 비밀번호는 받지도, 저장하지도 않음
- 메일 데이터는 서버로 보내지 않고 사용자 브라우저 안에서만 계산
- 사용 기록(7번)은 익명 번호, 이벤트, 사이트 도메인만 보냄. 이메일 주소·이름·메일 제목·본문은 보내지 않음

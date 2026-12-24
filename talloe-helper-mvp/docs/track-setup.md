# 사용 기록 설정 (구글 시트)

팀이 지표를 세려고, 사용자가 한 일을 구글 시트에 한 줄씩 모아요. 처음 한 번만 설정하면 돼요 (10분).

## 1. 기록용 구글 시트 만들기
1. sheets.new 에서 새 시트를 만들고 이름을 `탈퇴 도우미 사용 기록`으로 바꿔요.
2. 메뉴 **확장 프로그램 → Apps Script**를 눌러요.
3. 원래 있던 코드를 지우고 `docs/track-sheet.gs` 내용을 통째로 붙여넣고 저장해요.

## 2. 웹 앱으로 배포하기
1. 오른쪽 위 **배포 → 새 배포**를 눌러요.
2. 톱니바퀴에서 **웹 앱**을 골라요.
3. 실행: **나**, 액세스 권한: **모든 사용자**로 두고 **배포**를 눌러요.
4. 권한 허용 화면이 나오면 내 계정으로 허용해요.
5. 나오는 **웹 앱 URL**(https://script.google.com/macros/s/.../exec)을 복사해요.
   이 주소는 깃허브에 올리지 않아요.

## 3. Vercel에 주소 넣기
1. Vercel 프로젝트 → Settings → Environment Variables
2. Key `TRACK_WEBHOOK_URL`, Value에 복사한 주소, Environment는 Production
3. 저장한 뒤 **Redeploy**

## 4. 확인하기
배포 사이트를 열면 시트에 `events` 탭이 생기고 `visit` 줄이 쌓여요.

## 지표 세는 법 (시트에서)
- 활성화율(KR1): `mail_connected`가 있는 anonId 중, 7일 안에 `withdraw_done`이 있는 anonId 비율 (같은 사이트를 `withdraw_undo`로 되돌린 건 빼요)
- AI 안내 정확도(KR2): `route_feedback` 중 `result = ok` 비율 (kind별로 나눠 보기). 나머지 result는 달랐던 이유라서, 어디를 고칠지 정할 때 봐요
- 검증 경로 안내율: `withdraw_click` 중 `kind = direct` 비율
- 샘플 방문(`sample = TRUE`)은 빼고 세요.

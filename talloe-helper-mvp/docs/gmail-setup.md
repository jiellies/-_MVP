# Gmail 로그인 설정하기

"Gmail로 시작하기" 버튼이 실제로 동작하려면 Google Cloud에서 **클라이언트 ID** 하나를 만들어야 해요.
팀에서 한 명만 하면 되고, 15분 정도 걸려요. 돈은 들지 않아요.

## 0. 미리 알아 둘 것

- 서버가 없어서 "클라이언트 보안 비밀(secret)"은 쓰지 않아요. 클라이언트 ID만 있으면 돼요.
- 앱이 "테스트" 상태라서 **테스트 사용자로 등록한 Gmail만** 로그인할 수 있어요 (최대 100명). MVP 시연에는 이걸로 충분해요.
- 로그인할 때 "Google에서 확인하지 않은 앱"이라는 경고가 떠요. 테스트 상태에서는 정상이에요.
- 내 컴퓨터에서 파일을 더블클릭해서 여는 방식(`file://`)으로는 구글 로그인이 안 돼요. 아래 6번처럼 주소로 열어야 해요.

## 1. 프로젝트 만들기

1. https://console.cloud.google.com 에 Gmail 계정으로 들어가요.
2. 맨 위 프로젝트 선택 칸을 누르고 **새 프로젝트**를 눌러요.
3. 이름에 `talloe-helper`를 적고 **만들기**를 눌러요. 만든 프로젝트가 선택됐는지 위쪽에서 확인해요.

## 2. Gmail API 켜기

1. 위 검색창에 `Gmail API`를 검색해서 들어가요.
2. **사용(Enable)** 을 눌러요.

## 3. 로그인 화면 정보 적기 (Google Auth Platform)

1. 검색창에 `Google Auth Platform`을 검색해서 들어가요. 처음이면 **시작하기(Get started)** 가 보여요.
2. 앱 정보
   - 앱 이름: `탈퇴 도우미`
   - 사용자 지원 이메일: 내 Gmail
3. 대상(Audience): **외부(External)** 를 골라요.
4. 연락처 이메일에 내 Gmail을 적고, 정책에 동의한 뒤 **만들기**를 눌러요.

## 4. 테스트 사용자 등록

1. 왼쪽 메뉴 **대상(Audience)** 으로 가요.
2. **테스트 사용자(Test users)** 에서 **사용자 추가**를 눌러요.
3. 팀원 3명의 Gmail 주소를 넣고 저장해요. 시연 때 쓸 계정이 있으면 그것도 넣어요.

## 5. Gmail 읽기 권한 추가

1. 왼쪽 메뉴 **데이터 액세스(Data Access)** 로 가요.
2. **범위 추가 또는 삭제**를 누르고, 필터에 `gmail.readonly`를 검색해서 체크해요.
   목록에 안 보이면 아래 "직접 추가" 칸에 `https://www.googleapis.com/auth/gmail.readonly`를 붙여 넣어요.
3. **업데이트**, 그다음 **저장**을 눌러요.

## 6. 클라이언트 ID 만들기

1. 왼쪽 메뉴 **클라이언트(Clients)** 에서 **클라이언트 만들기**를 눌러요.
2. 애플리케이션 유형: **웹 애플리케이션**
3. 이름: `talloe-helper-web`
4. **승인된 자바스크립트 원본(Authorized JavaScript origins)** 에 두 줄을 추가해요. (리디렉션 URI는 비워 둬요)
   - `https://rin0623.github.io` (GitHub Pages로 열 때)
   - `http://localhost:8000` (내 컴퓨터에서 시험할 때)
5. **만들기**를 누르면 `…apps.googleusercontent.com`으로 끝나는 **클라이언트 ID**가 나와요. 복사해요.

## 7. 코드에 붙여 넣기

`talloe-helper-mvp/src/login/config.js` 파일을 열고 따옴표 안을 복사한 값으로 바꿔요.

```js
GOOGLE_CLIENT_ID: "1234567890-abcd.apps.googleusercontent.com"
```

## 8. 열어 보기

**방법 A. GitHub Pages (추천, 팀원 모두 같은 주소)**
저장소 주인이 GitHub 저장소 **Settings > Pages** 에서 Source를 `Deploy from a branch`, 브랜치를 `main`, 폴더를 `/ (root)`로 저장해요.
몇 분 뒤 이 주소로 열려요: `https://rin0623.github.io/-_mvp/talloe-helper-mvp/src/login/`

**방법 B. 내 컴퓨터**
저장소 폴더에서 터미널을 열고 `python3 -m http.server 8000`을 실행한 뒤,
브라우저로 `http://localhost:8000/talloe-helper-mvp/src/login/` 에 들어가요.

## 9. 로그인할 때

1. **Gmail로 시작하기**를 누르면 구글 창이 떠요. 테스트 사용자로 등록한 계정을 골라요.
2. "Google에서 확인하지 않은 앱" 화면이 나오면 **고급**을 누르고 **탈퇴 도우미(으)로 이동**을 눌러요.
3. Gmail 권한 체크 칸에 꼭 체크하고 **계속**을 눌러요.
4. 레포트 화면으로 넘어가서 지난주 메일을 세기 시작해요.

## 나중에 (MVP 이후)

누구나 로그인하게 하려면 앱을 "프로덕션"으로 바꾸고 구글 검수를 받아야 해요.
`gmail.readonly`는 구글이 "제한된 범위"로 분류해서, 검수에 보안 평가까지 필요하고 시간과 비용이 들어요. MVP 단계에서는 테스트 사용자 방식으로 시연해요.

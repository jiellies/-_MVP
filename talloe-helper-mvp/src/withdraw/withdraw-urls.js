/*
 * 실제 화면으로 확인한 탈퇴 화면 주소 (담당: 태린)
 *
 * 규칙
 *   - 블로그 안내는 틀릴 수 있어요. 로그인해서 실제 회원탈퇴 화면까지 들어간 뒤
 *     주소창 주소를 복사해서 넣어요. 탈퇴 버튼은 누르지 않아요.
 *   - verifiedAt에 확인한 날짜를 적어요.
 *   - src/shared/sites.json이 생기면 이 내용을 그 파일의 withdrawUrl, verifiedAt으로 옮기고 이 파일은 지워요.
 *
 * 열쇠는 사이트 도메인이에요 (sites의 domains와 같은 값).
 */
(function (root) {
  "use strict";

  var VERIFIED_WITHDRAW_URLS = {
    // 마이쿠팡 왼쪽 메뉴 "회원 탈퇴". 로그인하면 바로 이 화면으로 와요 (안내 동의 + 비밀번호 확인)
    "coupang.com": {
      url: "https://login.coupang.com/login/secession.pang",
      verifiedAt: "2026-12-11",
      note: "와우 멤버십은 먼저 해지해야 해요. 쿠팡캐시는 탈퇴하면 사라져요."
    },
    // 설정 → 계정 관리. 아래쪽 "데이터 및 계정 삭제"의 [계정 삭제]
    "pinterest.com": {
      url: "https://kr.pinterest.com/settings/account-settings/",
      verifiedAt: "2026-12-24",
      note: "아래로 내려 [계정 삭제]를 눌러요. [계정 비활성화]는 잠시 숨기기라서 탈퇴가 아니에요."
    },
    // 프로필 화면 맨 아래 "계정" 칸의 [계정 삭제]
    "skyscanner.com": {
      url: "https://www.skyscanner.co.kr/profile",
      verifiedAt: "2026-12-24",
      note: "맨 아래 [계정 삭제]를 눌러요. 이메일로 온 확인 링크까지 눌러야 끝나요."
    },
    // 계정 보안 → 계정 삭제 (주의 안내 + [계속]). PC 웹에는 메뉴가 없고 모바일 웹에서만 돼요
    "shopcider.com": {
      url: "https://m.shopcider.com/user/delete-account",
      verifiedAt: "2026-12-24",
      note: "휴대폰에서만 열려요. 남은 쿠폰과 배송 중인 주문이 없는지 먼저 확인하세요."
    },
    // 계정 설정 화면. 탈퇴할 때 가입한 방법(카카오 등)으로 한 번 더 인증해요
    "klook.com": {
      url: "https://www.klook.com/ko/account_setting/",
      verifiedAt: "2026-12-24",
      note: "탈퇴하려면 가입할 때 쓴 방법(카카오 등)으로 한 번 더 인증해요."
    },
    // 계정 삭제 안내 화면
    "spotify.com": {
      url: "https://www.spotify.com/us/account/delete/overview/",
      verifiedAt: "2026-12-24",
      note: ""
    },
    // 계정 설정 화면에 바로 삭제 버튼이 있어요
    "mentimeter.com": {
      url: "https://www.mentimeter.com/app/settings",
      verifiedAt: "2026-12-24",
      note: ""
    }
    // 무신사: 12/23에 직접 로그인해서 회원탈퇴 화면 주소를 확인한 뒤, 아래 // 를 지우고 주소와 날짜를 채워요.
    // 앞 항목 끝의 } 뒤에 쉼표(,)가 꼭 있어야 해요.
    // "musinsa.com": {
    //   url: "여기에 주소창 주소 붙여넣기",
    //   verifiedAt: "2026-12-23",
    //   note: ""
    // }
  };

  var api = { VERIFIED_WITHDRAW_URLS: VERIFIED_WITHDRAW_URLS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WithdrawUrls = api;
})(this);

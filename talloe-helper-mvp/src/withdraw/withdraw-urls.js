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

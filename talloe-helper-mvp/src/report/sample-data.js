/*
 * 샘플 데이터 (실제 Gmail 연결 전까지만 써요)
 *
 * SAMPLE_SITES: src/shared/sites.json이 생기면 그걸로 바꿔요. 모양은 docs/schema.md 1. Site와 같아요.
 * buildSampleInput(): 로그인 파트가 넘겨 줄 입력과 같은 모양을 만들어요.
 *   날짜는 "지난주 월요일"을 기준으로 만들어서 언제 열어도 최근 레포트처럼 보여요.
 */
(function (root) {
  "use strict";

  var SAMPLE_SITES = [
    {
      id: "coupang", name: "쿠팡", domains: ["coupang.com"],
      homeUrl: "https://www.coupang.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "와우 멤버십은 먼저 해지해야 해요.",
      breach: { date: "2025-11", summary: "고객 계정 정보 유출" },
      holds: ["주소", "결제수단", "연락처"]
    },
    {
      id: "interpark", name: "인터파크", domains: ["interpark.com"],
      homeUrl: "https://www.interpark.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "",
      breach: { date: "2016-05", summary: "회원 개인정보 유출" },
      holds: ["연락처", "생년월일"]
    },
    {
      id: "baemin", name: "배달의민족", domains: ["baemin.com", "woowahan.com"],
      homeUrl: "https://www.baemin.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["주소", "결제수단", "연락처"]
    },
    {
      id: "yogiyo", name: "요기요", domains: ["yogiyo.co.kr"],
      homeUrl: "https://www.yogiyo.co.kr", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["주소", "결제수단"]
    },
    {
      id: "musinsa", name: "무신사", domains: ["musinsa.com"],
      homeUrl: "https://www.musinsa.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["주소", "연락처"]
    },
    {
      id: "class101", name: "클래스101", domains: ["class101.net"],
      homeUrl: "https://class101.net", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["결제수단"]
    },
    {
      id: "yanolja", name: "야놀자", domains: ["yanolja.com"],
      homeUrl: "https://www.yanolja.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["연락처"]
    },
    {
      id: "inflearn", name: "인프런", domains: ["inflearn.com"],
      homeUrl: "https://www.inflearn.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: []
    },
    {
      id: "yes24", name: "예스24", domains: ["yes24.com"],
      homeUrl: "https://www.yes24.com", withdrawUrl: null, verifiedAt: null,
      beforeWithdraw: "", breach: null, holds: ["주소"]
    }
  ];

  // [보낸 주소, 이번 주 광고, 이번 주 광고 아님, 지난주 메일, 마지막 이용(몇 개월 전, null이면 기록 없음)]
  var PLAN = [
    ["news@email.coupang.com", 14, 2, 12, 0],
    ["event@musinsa.com", 11, 0, 9, 7],
    ["noreply@mail.yogiyo.co.kr", 9, 0, 10, 14],
    ["marketing@baemin.com", 7, 1, 8, 1],
    ["hello@class101.net", 6, 0, 3, null],
    ["tour@ticket.interpark.com", 5, 0, 6, 20],
    ["news@yanolja.com", 4, 0, 5, 9],
    ["noreply@inflearn.com", 2, 1, 2, 2],
    ["book@yes24.com", 3, 0, 1, 26],
    ["letter@newsletter.sample-shop.co.kr", 2, 0, 0, null]
  ];

  function lastMonday(today) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
    return d;
  }

  function iso(d) {
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function buildSampleInput(today) {
    var weekStart = lastMonday(today || new Date());
    var messages = [];
    var lastActivity = {};

    function push(from, dayOffset, promo) {
      var d = new Date(weekStart);
      d.setDate(d.getDate() + dayOffset);
      d.setHours(9 + (messages.length % 10), (messages.length * 7) % 60);
      messages.push({ from: from, date: d.toISOString(), labels: promo ? ["CATEGORY_PROMOTIONS"] : ["CATEGORY_UPDATES"] });
    }

    PLAN.forEach(function (p, idx) {
      var from = p[0];
      for (var i = 0; i < p[1]; i++) push(from, (i + idx) % 7, true);
      for (var j = 0; j < p[2]; j++) push(from, (j * 3 + idx) % 7, false);
      for (var k = 0; k < p[3]; k++) push(from, -7 + ((k + idx) % 7), true);
      if (p[4] !== null && p[2] === 0) {
        var act = new Date(weekStart);
        act.setMonth(act.getMonth() - p[4]);
        var host = from.split("@")[1].split(".").slice(-2).join(".");
        if (host === "co.kr") host = from.split("@")[1].split(".").slice(-3).join(".");
        lastActivity[host] = iso(act);
      }
    });

    return { weekStart: iso(weekStart), messages: messages, lastActivity: lastActivity };
  }

  var api = { SAMPLE_SITES: SAMPLE_SITES, buildSampleInput: buildSampleInput };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SampleData = api;
})(this);

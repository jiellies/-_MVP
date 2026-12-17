/*
 * 주간 레포트 만들기 (docs/schema.md 2. WeeklyReport, 3. SiteStat 기준)
 *
 * 로그인 파트가 Gmail에서 읽어 온 "메일 머리 정보"만 받아서 계산해요. 본문은 쓰지 않아요.
 *
 * 입력 (buildWeeklyReport의 첫 번째 인자)
 *   {
 *     weekStart: "2026-12-07",          // 이번 주 월요일
 *     messages: [                       // 이번 주 + 지난주 메일 (2주치)
 *       { from: "news@email.coupang.com", date: "2026-12-08T09:12:00+09:00",
 *         labels: ["CATEGORY_PROMOTIONS"] }
 *     ],
 *     lastActivity: { "coupang.com": "2026-11-30" }  // 선택. 1년 안에 광고 아닌 메일이 마지막으로 온 날
 *   }
 * 두 번째 인자: sites.json 배열
 *
 * 브라우저에서는 window.WeeklyReportBuilder, Node(테스트)에서는 require()로 써요.
 */
(function (root) {
  "use strict";

  var PROMO_LABEL = "CATEGORY_PROMOTIONS";
  // co.kr, or.kr 같은 2단계 도메인
  var SECOND_LEVEL = ["co", "or", "go", "ac", "ne", "re", "pe", "com", "net", "org"];

  function toDay(d) {
    var x = new Date(d);
    return new Date(x.getFullYear(), x.getMonth(), x.getDate());
  }

  function addDays(d, n) {
    var x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  }

  function formatDate(d) {
    var x = new Date(d);
    var m = String(x.getMonth() + 1).padStart(2, "0");
    var day = String(x.getDate()).padStart(2, "0");
    return x.getFullYear() + "-" + m + "-" + day;
  }

  // "쿠팡 <news@email.coupang.com>" -> "email.coupang.com"
  function hostOf(from) {
    var m = String(from || "").match(/@([^>\s]+)/);
    return m ? m[1].toLowerCase().replace(/\.$/, "") : "";
  }

  // 하위 도메인을 합쳐요. sites.json에 있으면 그 도메인, 없으면 끝의 두 칸(co.kr이면 세 칸)
  function normalizeDomain(host, sites) {
    for (var i = 0; i < sites.length; i++) {
      var ds = sites[i].domains || [];
      for (var j = 0; j < ds.length; j++) {
        var d = ds[j].toLowerCase();
        if (host === d || host.endsWith("." + d)) return { domain: d, site: sites[i] };
      }
    }
    var parts = host.split(".");
    var keep = parts.length >= 3 && SECOND_LEVEL.indexOf(parts[parts.length - 2]) >= 0 ? 3 : 2;
    return { domain: parts.slice(-keep).join("."), site: null };
  }

  function laterDate(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    return new Date(a) >= new Date(b) ? a : b;
  }

  /**
   * @returns {object} WeeklyReport. sites는 mailCount 많은 순
   */
  function buildWeeklyReport(input, sites) {
    sites = sites || [];
    var weekStart = toDay(input.weekStart);
    var weekEnd = addDays(weekStart, 7); // 다음 주 월요일 0시 전까지
    var lastWeekStart = addDays(weekStart, -7);
    var yearAgo = addDays(weekEnd, -365);
    var activity = input.lastActivity || {};
    var byDomain = {};

    (input.messages || []).forEach(function (msg) {
      var host = hostOf(msg.from);
      if (!host) return;
      var when = new Date(msg.date);
      var norm = normalizeDomain(host, sites);
      var row = byDomain[norm.domain];
      if (!row) {
        row = byDomain[norm.domain] = {
          domain: norm.domain,
          siteId: norm.site ? norm.site.id : null,
          name: norm.site ? norm.site.name : norm.domain,
          mailCount: 0,
          promoCount: 0,
          lastWeekCount: 0,
          lastActivityAt: null
        };
      }
      var isPromo = (msg.labels || []).indexOf(PROMO_LABEL) >= 0;
      if (when >= weekStart && when < weekEnd) {
        row.mailCount += 1;
        if (isPromo) row.promoCount += 1;
      } else if (when >= lastWeekStart && when < weekStart) {
        row.lastWeekCount += 1;
      }
      if (!isPromo && when < weekEnd) {
        row.lastActivityAt = laterDate(row.lastActivityAt, formatDate(when));
      }
    });

    var list = Object.keys(byDomain).map(function (d) {
      var row = byDomain[d];
      row.lastActivityAt = laterDate(row.lastActivityAt, activity[d] || null);
      if (row.lastActivityAt && new Date(row.lastActivityAt) < yearAgo) row.lastActivityAt = null;
      return row;
    });

    // 이번 주에 메일이 온 사이트만, 많이 온 순. 같으면 이름순
    var thisWeek = list
      .filter(function (r) { return r.mailCount > 0; })
      .sort(function (a, b) {
        return b.mailCount - a.mailCount || a.name.localeCompare(b.name, "ko");
      });

    var sixMonthsAgo = addDays(weekEnd, -1);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    return {
      weekStart: formatDate(weekStart),
      totalMails: thisWeek.reduce(function (s, r) { return s + r.mailCount; }, 0),
      senderCount: thisWeek.length,
      unusedMailCount: thisWeek
        .filter(function (r) { return !r.lastActivityAt || new Date(r.lastActivityAt) < sixMonthsAgo; })
        .reduce(function (s, r) { return s + r.mailCount; }, 0),
      sites: thisWeek
    };
  }

  /**
   * 레포트의 사이트마다 위험도를 붙이고, 3단계로 나눠요.
   * @returns {{rows: object[], groups: {high: object[], mid: object[], low: object[]}}}
   */
  function classifyByRisk(report, sites, computeRisk, today) {
    var siteById = {};
    (sites || []).forEach(function (s) { siteById[s.id] = s; });
    var when = today || addDays(toDay(report.weekStart), 6);
    var rows = report.sites.map(function (stat, i) {
      var site = stat.siteId ? siteById[stat.siteId] || null : null;
      return { rank: i + 1, stat: stat, site: site, risk: computeRisk(stat, site, when) };
    });
    var groups = { high: [], mid: [], low: [] };
    rows.forEach(function (r) { groups[r.risk.level].push(r); });
    return { rows: rows, groups: groups };
  }

  /**
   * 사용자가 "탈퇴 필요 없음"으로 남겨 둔 사이트를 따로 빼요.
   * 남겨 둔 사이트는 목록과 위험도 칩 숫자에서 빠지고, 순위는 남은 사이트끼리 다시 매겨요.
   * 이미 탈퇴한 사이트(r.done)는 남겨 둔 기록이 있어도 목록에 그대로 둬요.
   * @param {object[]} rows  classifyByRisk의 rows (render.js에서는 done이 붙은 행)
   * @param {object[]} keepList  localStorage "keepSites" ({ siteId, domain, keptAt })
   * @returns {{active: object[], kept: object[]}}  kept의 각 행에는 keep 기록이 붙어요
   */
  function splitKept(rows, keepList) {
    keepList = keepList || [];
    var active = [];
    var kept = [];
    rows.forEach(function (r) {
      var rec = keepList.filter(function (k) {
        return k.domain === r.stat.domain || (r.stat.siteId && k.siteId === r.stat.siteId);
      })[0];
      if (rec && !r.done) kept.push(Object.assign({}, r, { keep: rec }));
      else active.push(Object.assign({}, r, { rank: active.length + 1 }));
    });
    return { active: active, kept: kept };
  }

  var api = {
    buildWeeklyReport: buildWeeklyReport,
    classifyByRisk: classifyByRisk,
    splitKept: splitKept,
    normalizeDomain: normalizeDomain,
    hostOf: hostOf,
    formatDate: formatDate
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WeeklyReportBuilder = api;
})(this);

/*
 * 위험도 계산 (docs/schema.md 4. RiskResult 기준)
 *
 * 점수
 *   유출 이력 있음 (breach)                         +3
 *   이용 기록 없음 12개월 이상 (또는 기록 없음)      +2
 *   이용 기록 없음 6~11개월                          +1
 *   주소나 결제수단을 가짐                           +1
 * 합계 4점 이상 high(탈퇴 위험 높음), 2~3점 mid(탈퇴 권장), 0~1점 low(안전함)
 *
 * 브라우저에서는 window.Risk, Node(테스트)에서는 require()로 써요.
 */
(function (root) {
  "use strict";

  var LEVELS = {
    high: { label: "탈퇴 위험 높음", badge: "badge-high" },
    mid: { label: "탈퇴 권장", badge: "badge-mid" },
    low: { label: "안전함", badge: "badge-low" }
  };

  // 두 날짜 사이가 몇 개월인지 (일 단위는 버림)
  function monthsBetween(from, to) {
    var a = new Date(from);
    var b = new Date(to);
    var months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (b.getDate() < a.getDate()) months -= 1;
    return Math.max(0, months);
  }

  /**
   * @param {object} stat  SiteStat (lastActivityAt 사용)
   * @param {object|null} site  sites.json의 Site. 없으면 null
   * @param {Date|string} today  기준 날짜
   * @returns {{level: "high"|"mid"|"low", score: number, reasons: string[]}}
   */
  function computeRisk(stat, site, today) {
    var score = 0;
    var reasons = [];
    var now = today ? new Date(today) : new Date();

    if (site && site.breach) {
      score += 3;
      reasons.push("유출 이력 있음 (" + site.breach.date + ")");
    }

    if (!stat.lastActivityAt) {
      score += 2;
      reasons.push("1년 넘게 이용 기록 없음");
    } else {
      var months = monthsBetween(stat.lastActivityAt, now);
      if (months >= 12) {
        score += 2;
        reasons.push(Math.floor(months / 12) + "년 넘게 이용 기록 없음");
      } else if (months >= 6) {
        score += 1;
        reasons.push(months + "개월째 이용 기록 없음");
      }
    }

    var holds = (site && site.holds) || [];
    var sensitive = holds.filter(function (h) {
      return h === "주소" || h === "결제수단";
    });
    if (sensitive.length) {
      score += 1;
      reasons.push(sensitive.join(", ") + " 저장됨");
    }

    var level = score >= 4 ? "high" : score >= 2 ? "mid" : "low";
    return { level: level, score: score, reasons: reasons };
  }

  var api = { computeRisk: computeRisk, monthsBetween: monthsBetween, LEVELS: LEVELS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Risk = api;
})(this);

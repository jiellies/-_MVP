/*
 * 주간 레포트 화면 그리기
 *
 * 다른 파트와 만나는 곳
 *   ReportScreen.show(input, sites)  로그인 파트가 Gmail에서 읽은 입력을 넘기면 화면을 다시 그려요.
 *   window.ReportHooks.onWithdraw(siteStat, site)  탈퇴 파트가 이 함수를 정해 두면 [탈퇴]를 누를 때 불려요.
 *   localStorage "withdrawRecords"  탈퇴 파트가 저장한 기록을 읽어서 "탈퇴 완료"로 보여 줘요.
 */
(function (root) {
  "use strict";

  var Builder = root.WeeklyReportBuilder;
  var Risk = root.Risk;
  var state = { filter: null, report: null, classified: null, sites: [] };

  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function readWithdrawRecords() {
    try {
      var list = JSON.parse(localStorage.getItem("withdrawRecords") || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function isWithdrawn(stat, records) {
    return records.some(function (r) {
      return r.domain === stat.domain || (stat.siteId && r.siteId === stat.siteId);
    });
  }

  function weekLabel(weekStart) {
    var a = new Date(weekStart + "T00:00:00");
    var b = new Date(a);
    b.setDate(a.getDate() + 6);
    function f(d) { return (d.getMonth() + 1) + "월 " + d.getDate() + "일"; }
    return f(a) + "부터 " + f(b) + "까지";
  }

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  function drawStats(report) {
    var lastWeek = report.sites.reduce(function (s, r) { return s + r.lastWeekCount; }, 0);
    var diff = report.totalMails - lastWeek;
    var diffText = diff > 0 ? "지난주보다 " + diff + "통 많아요" : diff < 0 ? "지난주보다 " + (-diff) + "통 적어요" : "지난주와 같아요";
    $("stats").innerHTML =
      '<div class="card stat"><span class="caption">받은 메일</span>' +
      '<span class="stat-num">' + report.totalMails + '<span class="stat-unit">통</span></span></div>' +
      '<div class="card stat"><span class="caption">보낸 사이트</span>' +
      '<span class="stat-num">' + report.senderCount + '<span class="stat-unit">곳</span></span></div>' +
      '<div class="card stat"><span class="caption">안 쓰는 곳 메일</span>' +
      '<span class="stat-num">' + report.unusedMailCount + '<span class="stat-unit">통</span></span></div>';
    $("stats-note").textContent = diffText;
  }

  function drawRiskTabs(active) {
    var html = ["high", "mid", "low"].map(function (lv) {
      var info = Risk.LEVELS[lv];
      var n = active.filter(function (r) { return r.risk.level === lv; }).length;
      return '<button type="button" class="risk-tab" data-level="' + lv + '" aria-pressed="' + (state.filter === lv) + '">' +
        '<span class="badge ' + info.badge + '">' + info.label + "</span>" +
        '<span class="count">' + n + "<small>곳</small></span></button>";
    }).join("");
    $("risk-tabs").innerHTML = html;
  }

  function drawList(rows, records) {
    var shown = state.filter
      ? rows.filter(function (r) { return !r.done && r.risk.level === state.filter; })
      : rows;
    var max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.stat.mailCount; })));

    $("list-title").textContent = state.filter
      ? Risk.LEVELS[state.filter].label + " 사이트"
      : "메일 많이 온 순서";
    $("show-all").hidden = !state.filter;

    if (!shown.length) {
      $("site-list").innerHTML = '<li class="empty muted">여기에 해당하는 사이트가 없어요</li>';
      return;
    }

    $("site-list").innerHTML = shown.map(function (r) {
      var s = r.stat;
      var info = Risk.LEVELS[r.risk.level];
      var badge = r.done
        ? '<span class="badge badge-done">탈퇴 완료</span>'
        : '<span class="badge ' + info.badge + '">' + info.label + "</span>";
      var reason = r.done
        ? "탈퇴 후에도 메일이 왔어요"
        : r.risk.reasons[0] || "특별한 위험 요소 없음";
      var action = r.done
        ? ""
        : '<button type="button" class="btn btn-small" data-withdraw="' + esc(s.domain) + '">탈퇴</button>';
      return '<li class="site-row">' +
        '<span class="rank">' + r.rank + "</span>" +
        '<div class="site-main">' +
          '<div class="site-name">' + esc(s.name) + ' <span class="site-count">' + s.mailCount + "통</span></div>" +
          '<div class="site-reason">' + esc(reason) + "</div>" +
          '<div class="bar"><span style="width:' + Math.round(s.mailCount / max * 100) + '%"></span></div>' +
        "</div>" +
        '<div class="site-side">' + badge + action + "</div>" +
      "</li>";
    }).join("");
  }

  function draw() {
    var records = readWithdrawRecords();
    var rows = state.classified.rows.map(function (r) {
      return Object.assign({}, r, { done: isWithdrawn(r.stat, records) });
    });
    var active = rows.filter(function (r) { return !r.done; });
    drawStats(state.report);
    drawRiskTabs(active);
    drawList(rows, records);
  }

  function show(input, sites, options) {
    options = options || {};
    state.sites = sites || [];
    state.report = Builder.buildWeeklyReport(input, state.sites);
    state.classified = Builder.classifyByRisk(state.report, state.sites, Risk.computeRisk, options.today);
    state.filter = null;
    $("week").textContent = weekLabel(state.report.weekStart);
    $("sample-tag").hidden = !options.sample;
    draw();
    return state.report;
  }

  function bindEvents() {
    $("risk-tabs").addEventListener("click", function (e) {
      var b = e.target.closest("[data-level]");
      if (!b) return;
      state.filter = state.filter === b.dataset.level ? null : b.dataset.level;
      draw();
    });
    $("show-all").addEventListener("click", function () {
      state.filter = null;
      draw();
    });
    $("site-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-withdraw]");
      if (!b) return;
      var row = state.classified.rows.filter(function (r) { return r.stat.domain === b.dataset.withdraw; })[0];
      if (!row) return;
      var hooks = root.ReportHooks || {};
      if (typeof hooks.onWithdraw === "function") hooks.onWithdraw(row.stat, row.site);
      else toast(row.stat.name + " 탈퇴 화면은 탈퇴 파트와 연결하면 열려요");
    });
  }

  root.ReportScreen = { show: show, redraw: function () { if (state.report) draw(); }, bindEvents: bindEvents };
})(this);

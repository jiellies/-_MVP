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

  function findRecord(stat, records) {
    return records.filter(function (r) {
      return r.domain === stat.domain || (stat.siteId && r.siteId === stat.siteId);
    })[0] || null;
  }

  // 탈퇴한 사이트의 행 표시. 탈퇴 파트(src/withdraw/check.js)가 있으면 "탈퇴 후 메일 N통"까지 보여 줘요
  function doneView(record) {
    if (root.WithdrawCheck) return root.WithdrawCheck.describe(record);
    return { label: "탈퇴 완료", badge: "badge-done", reason: "", retry: false };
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
    var items = [
      [report.totalMails, "받은 메일"],
      [report.senderCount, "보낸 사이트"],
      [report.unusedMailCount, "안 쓰는 곳 메일"]
    ];
    $("stats").innerHTML = items.map(function (it) {
      return '<div class="stat"><span class="stat-num">' + it[0] + '</span><span class="stat-label">' + it[1] + "</span></div>";
    }).join("");
  }

  // 제목 옆 칩 3개: 단계 이름과 사이트 수. 누르면 그 단계만 보여요
  function drawRiskTabs(active) {
    $("risk-tabs").innerHTML = ["high", "mid", "low"].map(function (lv) {
      var info = Risk.LEVELS[lv];
      var n = active.filter(function (r) { return r.risk.level === lv; }).length;
      return '<button type="button" class="chip ' + info.badge + '" data-level="' + lv + '" aria-pressed="' + (state.filter === lv) + '">' +
        info.label + " " + n + "</button>";
    }).join("");
    $("risk-tabs").classList.toggle("filtering", !!state.filter);
  }

  function drawList(rows) {
    var shown = state.filter
      ? rows.filter(function (r) { return !r.done && r.risk.level === state.filter; })
      : rows;

    if (!shown.length) {
      $("site-list").innerHTML = '<li class="empty muted">여기에 해당하는 사이트가 없어요</li>';
      return;
    }

    $("site-list").innerHTML = shown.map(function (r) {
      var s = r.stat;
      var info = Risk.LEVELS[r.risk.level];
      var dv = r.done ? doneView(r.record) : null;
      var badge = r.done
        ? '<span class="badge ' + dv.badge + '">' + dv.label + "</span>"
        : '<span class="badge ' + info.badge + '">' + info.label + "</span>";
      var reason = r.done ? dv.reason : r.risk.reasons[0] || "";
      return '<li class="site-row">' +
        '<span class="rank">' + r.rank + "</span>" +
        '<div class="site-main">' +
          '<div class="site-name">' + esc(s.name) + "</div>" +
          '<div class="site-count">메일 ' + s.mailCount + "통</div>" +
          (reason ? '<div class="site-reason">' + esc(reason) + "</div>" : "") +
        "</div>" +
        badge +
        '<button type="button" class="btn btn-small" data-withdraw="' + esc(s.domain) + '"' + (r.done && !dv.retry ? " disabled" : "") + ">탈퇴</button>" +
      "</li>";
    }).join("");
  }

  function draw() {
    var records = readWithdrawRecords();
    var rows = state.classified.rows.map(function (r) {
      var record = findRecord(r.stat, records);
      return Object.assign({}, r, { done: !!record, record: record });
    });
    var active = rows.filter(function (r) { return !r.done; });
    drawStats(state.report);
    drawRiskTabs(active);
    drawList(rows);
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

/*
 * 탈퇴 연결 (와이어프레임 4·5·6번, 담당: 태린)
 *
 *   [탈퇴] → 4. 탈퇴 화면 찾는 중 → 찾았어요 (탈퇴 화면을 새 탭으로 열기)
 *          → 5. 사용자가 사이트에서 직접 로그인하고 탈퇴 → 6. 탈퇴 확인
 *
 * 다른 파트와 만나는 곳
 *   window.ReportHooks.onWithdraw = WithdrawFlow.open   레포트의 [탈퇴] 버튼이 부르면 이 흐름이 열려요.
 *   localStorage "withdrawRecords"                     탈퇴 기록을 저장해요 (docs/schema.md 5번).
 *   ReportScreen.redraw()                              기록을 저장한 뒤 레포트에 "탈퇴 완료"를 다시 그려요.
 *
 * 탈퇴 화면 찾기
 *   1) 팀이 실제로 확인한 주소(withdraw-urls.js)가 있으면 그걸 바로 써요.
 *   2) 없으면 로딩 화면 동안 /api/find-withdraw 를 불러, AI가 공식 고객센터 안내를 검색해
 *      탈퇴 화면 주소와 메뉴 순서를 찾아요. 찾은 결과는 이 브라우저에 30일 저장해요.
 *   3) AI도 못 찾으면 공식 사이트 + 메뉴 순서, 모르는 사이트는 검색으로 보내요.
 * 비밀번호는 받지 않고, 마지막 탈퇴 버튼은 사용자가 사이트에서 직접 눌러요.
 */
(function (root) {
  "use strict";

  var RECORD_KEY = "withdrawRecords";

  // ---------- 화면 없이 쓰는 부분 (테스트 가능) ----------

  function verifiedFor(stat, site, verified) {
    verified = verified || {};
    var domains = [stat.domain].concat((site && site.domains) || []);
    for (var i = 0; i < domains.length; i++) {
      if (verified[domains[i]]) return verified[domains[i]];
    }
    return null;
  }

  /**
   * 어디로 보낼지 정해요.
   * kind: "direct" 확인된 탈퇴 화면 / "home" 공식 사이트 / "search" 검색
   */
  function resolveTarget(stat, site, verified) {
    var v = verifiedFor(stat, site, verified);
    if (v) return { kind: "direct", url: v.url, verifiedAt: v.verifiedAt, note: v.note || "" };
    if (site && site.withdrawUrl) {
      return { kind: "direct", url: site.withdrawUrl, verifiedAt: site.verifiedAt || null, note: site.beforeWithdraw || "" };
    }
    if (site && site.homeUrl) return { kind: "home", url: site.homeUrl, verifiedAt: null, note: site.beforeWithdraw || "" };
    return {
      kind: "search",
      url: "https://www.google.com/search?q=" + encodeURIComponent((stat.name || stat.domain) + " 회원탈퇴"),
      verifiedAt: null,
      note: ""
    };
  }

  function todayYmd(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** docs/schema.md 5. WithdrawRecord */
  function buildRecord(stat, site, now) {
    return {
      siteId: (site && site.id) || stat.siteId || stat.domain,
      domain: stat.domain,
      withdrawnAt: todayYmd(now),
      mailsBefore: stat.mailCount || 0,
      mailsAfter: null
    };
  }

  /** 같은 사이트 기록이 있으면 새 기록으로 바꿔요 */
  function mergeRecords(list, record) {
    return (list || []).filter(function (r) {
      return r.domain !== record.domain && r.siteId !== record.siteId;
    }).concat([record]);
  }

  function loadRecords() {
    try {
      var list = JSON.parse(root.localStorage.getItem(RECORD_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecord(record) {
    try {
      root.localStorage.setItem(RECORD_KEY, JSON.stringify(mergeRecords(loadRecords(), record)));
    } catch (e) { /* 저장이 막힌 브라우저에서는 넘어가요 */ }
  }

  // ---------- 화면 ----------

  var el = null;
  var timer = 0;
  var lastFocus = null;

  function esc(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function ensureEl() {
    if (el) return el;
    el = document.createElement("div");
    el.className = "wd-backdrop";
    el.hidden = true;
    el.innerHTML = '<section class="wd-sheet" role="dialog" aria-modal="true" aria-labelledby="wd-title" tabindex="-1"></section>';
    el.addEventListener("click", function (e) {
      if (e.target === el) close();
    });
    document.addEventListener("keydown", function (e) {
      if (!el.hidden && e.key === "Escape") close();
    });
    document.body.appendChild(el);
    return el;
  }

  function sheet() { return ensureEl().querySelector(".wd-sheet"); }

  function render(html) {
    var s = sheet();
    s.innerHTML = html;
    s.focus();
  }

  var FIND_STEPS = ["사이트 확인", "공식 안내에서 탈퇴 메뉴 찾기", "탈퇴 화면 주소 확인"];

  function stepList(done) {
    return '<ol class="wd-steps">' + FIND_STEPS.map(function (t, i) {
      var cls = i < done ? "done" : i === done ? "now" : "";
      return '<li class="' + cls + '">' + t + "</li>";
    }).join("") + "</ol>";
  }

  function showFinding(stat, done) {
    render(
      '<div class="wd-center">' +
        '<div class="wd-spinner" aria-hidden="true"></div>' +
        '<h2 class="wd-title" id="wd-title">' + esc(stat.name) + " 탈퇴 화면을 찾고 있어요</h2>" +
        '<p class="wd-lead">AI가 공식 고객센터 안내를 읽고 있어요</p>' +
        stepList(done) +
      "</div>"
    );
  }

  function showReady(stat, site, target) {
    var lead = {
      direct: "로그인하면 회원탈퇴 화면으로 바로 이어져요. 마지막 탈퇴 버튼은 직접 눌러 주세요.",
      ai: "AI가 공식 안내에서 찾은 탈퇴 화면이에요. 로그인하면 이어져요. 마지막 탈퇴 버튼은 직접 눌러 주세요.",
      home: "탈퇴 화면 주소는 찾지 못했어요. 공식 사이트에서 아래 순서로 가 보세요.",
      search: "목록에 없는 사이트예요. 검색 결과에서 공식 탈퇴 안내를 찾아 주세요."
    }[target.kind];
    if (target.kind === "home" && !(target.steps && target.steps.length)) {
      lead = "탈퇴 화면 주소는 찾지 못했어요. 공식 사이트에서 회원정보나 설정 메뉴를 찾아 주세요.";
    }
    var openLabel = { direct: "탈퇴 화면 열기", ai: "탈퇴 화면 열기", home: "공식 사이트 열기", search: "탈퇴 방법 검색하기" }[target.kind];
    var found = target.kind === "direct" || target.kind === "ai";
    var note = target.note || (site && site.beforeWithdraw) || "";
    var steps = target.steps || [];
    var meta = target.kind === "direct" && target.verifiedAt
      ? "탈퇴 화면 주소 확인: " + esc(target.verifiedAt)
      : target.sources && target.sources.length
        ? '참고한 안내: <a href="' + esc(target.sources[0]) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(target.sources[0])) + "</a>"
        : "";

    render(
      '<h2 class="wd-title" id="wd-title">' + esc(stat.name) + (found ? " 탈퇴 화면을 찾았어요" : " 탈퇴 안내") + "</h2>" +
      '<p class="wd-lead">' + lead + "</p>" +
      (note ? '<div class="wd-note"><strong>먼저 확인</strong><p>' + esc(note) + "</p></div>" : "") +
      (steps.length ? '<div class="wd-path"><strong>' + (found ? "화면이 다르면 이 순서로 가요" : "탈퇴 메뉴 순서") + '</strong><p>' +
        steps.map(esc).join(' <span aria-hidden="true">›</span> ') + "</p></div>" : "") +
      '<a class="btn btn-primary wd-open" href="' + esc(target.url) + '" target="_blank" rel="noopener noreferrer" data-wd="open">' + openLabel + "</a>" +
      '<p class="wd-hint" id="wd-hint">새 탭에서 탈퇴를 마치고 이 화면으로 돌아와 주세요.</p>' +
      '<div class="wd-actions">' +
        '<button type="button" class="btn" data-wd="done">탈퇴를 마쳤어요</button>' +
        '<button type="button" class="btn wd-ghost" data-wd="cancel">나중에 할게요</button>' +
      "</div>" +
      (meta ? '<p class="wd-meta">' + meta + "</p>" : "")
    );

    sheet().onclick = function (e) {
      var b = e.target.closest("[data-wd]");
      if (!b) return;
      if (b.dataset.wd === "open") sheet().querySelector(".wd-hint").classList.add("on");
      if (b.dataset.wd === "cancel") close();
      if (b.dataset.wd === "done") {
        saveRecord(buildRecord(stat, site));
        if (root.ReportScreen && typeof root.ReportScreen.redraw === "function") root.ReportScreen.redraw();
        showDone(stat);
      }
    };
  }

  function hostOf(url) {
    try { return new URL(url).hostname; } catch (e) { return url; }
  }

  function showDone(stat) {
    render(
      '<div class="wd-center">' +
        '<svg class="wd-check" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M14 24l7 7 13-14"/></svg>' +
        '<span class="badge badge-done">탈퇴 완료</span>' +
        '<h2 class="wd-title" id="wd-title">' + esc(stat.name) + " 탈퇴를 기록했어요</h2>" +
      "</div>" +
      '<div class="wd-note"><strong>광고 메일이 끊겼는지 확인해요</strong>' +
        "<p>내일부터 레포트에서 " + esc(stat.name) + " 메일이 또 왔는지 세어서 보여 드릴게요. 메일이 또 오면 다시 탈퇴할 수 있게 알려 드려요.</p></div>" +
      '<button type="button" class="btn btn-primary wd-open" data-wd="back">레포트로 돌아가기</button>'
    );
    sheet().onclick = function (e) {
      if (e.target.closest("[data-wd='back']")) close();
    };
  }

  // ---------- AI로 찾기 ----------

  var CACHE_KEY = "aiWithdrawCache";
  var CACHE_DAYS = 30;
  var API_URL = root.WITHDRAW_API_URL || "/api/find-withdraw";
  var runId = 0;

  function cacheGet(domain) {
    try {
      var c = JSON.parse(root.localStorage.getItem(CACHE_KEY) || "{}")[domain];
      if (c && Date.now() - c.at < CACHE_DAYS * 864e5) return c.result;
    } catch (e) { /* 없으면 새로 찾아요 */ }
    return null;
  }

  function cacheSet(domain, result) {
    try {
      var all = JSON.parse(root.localStorage.getItem(CACHE_KEY) || "{}");
      all[domain] = { at: Date.now(), result: result };
      root.localStorage.setItem(CACHE_KEY, JSON.stringify(all));
    } catch (e) { /* 저장이 막혀도 괜찮아요 */ }
  }

  /** 서버의 AI 찾기를 불러요. 실패하면 null */
  function findWithAi(stat, site) {
    var domains = (site && site.domains && site.domains.length) ? site.domains : [stat.domain];
    var cached = cacheGet(domains[0]);
    if (cached) return Promise.resolve(cached);
    if (typeof fetch !== "function" || location.protocol === "file:") return Promise.resolve(null);
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);
    return fetch(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: stat.name, domains: domains, homeUrl: (site && site.homeUrl) || "" }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(t);
      return r.ok ? r.json() : null;
    }).then(function (result) {
      if (result && (result.withdrawUrl || (result.steps && result.steps.length))) cacheSet(domains[0], result);
      return result;
    }).catch(function () {
      clearTimeout(t);
      return null;
    });
  }

  /** AI 결과를 원래 행선지에 합쳐요 (테스트 가능) */
  function applyAiResult(fallback, ai) {
    if (!ai) return fallback;
    var extra = { steps: ai.steps || [], sources: ai.sources || [], note: ai.note || fallback.note || "" };
    if (ai.withdrawUrl) return Object.assign({}, fallback, extra, { kind: "ai", url: ai.withdrawUrl, verifiedAt: null });
    return Object.assign({}, fallback, extra);
  }

  function wait(ms) { return new Promise(function (r) { timer = setTimeout(r, ms); }); }

  function open(stat, site) {
    var my = ++runId;
    lastFocus = document.activeElement;
    ensureEl().hidden = false;
    document.body.classList.add("wd-lock");
    clearTimeout(timer);
    showFinding(stat, 0);

    var target = resolveTarget(stat, site, root.WithdrawUrls && root.WithdrawUrls.VERIFIED_WITHDRAW_URLS);
    var stillMine = function () { return my === runId && el && !el.hidden; };

    // 팀이 확인한 주소가 있으면 AI 없이 바로 보여 줘요
    if (target.kind === "direct") {
      wait(500).then(function () { if (stillMine()) showFinding(stat, 2); return wait(500); })
        .then(function () { if (stillMine()) showReady(stat, site, target); });
      return;
    }

    var ai = findWithAi(stat, site);
    wait(700).then(function () {
      if (stillMine()) showFinding(stat, 1);
      return Promise.all([ai, wait(500)]);
    }).then(function (res) {
      if (!stillMine()) return;
      showFinding(stat, 2);
      return wait(400).then(function () {
        if (stillMine()) showReady(stat, site, applyAiResult(target, res[0]));
      });
    });
  }

  function close() {
    clearTimeout(timer);
    if (!el) return;
    el.hidden = true;
    document.body.classList.remove("wd-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  var api = {
    open: open,
    close: close,
    resolveTarget: resolveTarget,
    applyAiResult: applyAiResult,
    buildRecord: buildRecord,
    mergeRecords: mergeRecords,
    todayYmd: todayYmd
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WithdrawFlow = api;
})(this);

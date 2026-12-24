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

  /*
   * 화면 문구 (사람이 직접 다듬어요)
   * 아래는 개발용 초안이에요. 출시 전에 팀이 직접 읽고 고쳐 주세요. 따옴표 안만 바꾸면 돼요.
   */
  var COPY = {
    // 탈퇴 화면을 연 뒤 보이는 안내. 쿠팡처럼 로그인 후 첫 화면으로 보내는 사이트를 위한 문구예요.
    afterLogin: "로그인하고 이 창으로 돌아와서 [탈퇴 화면으로 바로 가기]를 눌러 주세요.",
    // 탈퇴 화면을 찾은 사이트: 처음엔 사이트로 보내 로그인하게 하고, 돌아오면 탈퇴 화면으로 바로 보내요
    goSite: "탈퇴 사이트로 이동하기",
    goWithdraw: "탈퇴 화면으로 바로 가기",
    afterGo: "탈퇴를 마치고 이 창으로 돌아와 주세요.",
    // 로그인하고 돌아왔을 때 뜨는 화면
    goTitle: "로그인하셨나요?",
    goLead: "아래 버튼을 누르면 탈퇴 화면으로 바로 가요.",
    goAlreadyDone: "이미 탈퇴를 마쳤어요",
    goLater: "나중에 할게요",
    // 새 탭에서 이 화면으로 돌아오면 자동으로 묻는 화면
    askTitle: "탈퇴 마치셨나요?",
    askLead: "탈퇴를 마쳤다면 탈퇴가 잘 됐는지 확인해 드릴게요.",
    askYes: "네, 마쳤어요",
    askNo: "아직이에요",
    // 로그인만 하고 돌아온 사람을 위한 버튼 (로그인 후 첫 화면으로 보내는 사이트가 많아요)
    askReopen: "탈퇴 화면 다시 열기",
    askReopenHome: "사이트 다시 열기",
    // 탈퇴 완료 화면에서 안내가 정확했는지 묻는 부분
    feedbackTitle: "저희의 안내가 정확했나요?",
    feedbackOk: "안내한 대로 탈퇴했어요",
    feedbackDifferent: "안내와 달랐어요",
    // "안내와 달랐어요"를 누르면 한 번 더 고르는 이유 (기록: result 칸)
    reasonTitle: "어디서 달랐나요?",
    reasons: [
      { id: "wrong_page", label: "엉뚱한 화면이 열렸어요" },
      { id: "no_button", label: "탈퇴 버튼을 못 찾았어요" },
      { id: "blocked", label: "로그인·본인인증에서 막혔어요" },
      { id: "app_only", label: "앱에서만 탈퇴할 수 있었어요" }
    ],
    feedbackThanks: "알려 주셔서 고마워요. 서비스 개발에 적극 반영할게요.",
    // 탈퇴를 안 했는데 "마쳤어요"를 잘못 눌렀을 때: 완료 화면에서 안내 화면으로 돌아가요
    undoBack: "아직 탈퇴 안 했어요 · 이전 화면으로",
    // 레포트 목록에서 되돌릴 때 (창을 닫은 뒤에 알아챈 경우)
    undoToast: "탈퇴 완료 표시를 지웠어요. 다시 탈퇴할 수 있어요."
  };

  function track(name, props) {
    if (root.Track && typeof root.Track.event === "function") root.Track.event(name, props);
  }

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

  /** 잘못 누른 탈퇴 기록을 지워요. 지웠으면 true */
  function removeRecord(list, domain) {
    return (list || []).filter(function (r) { return r.domain !== domain; });
  }

  function undoRecord(domain, via, silent) {
    var before = loadRecords();
    var after = removeRecord(before, domain);
    if (after.length === before.length) return false;
    try { root.localStorage.setItem(RECORD_KEY, JSON.stringify(after)); } catch (e) { return false; }
    track("withdraw_undo", { domain: domain, via: via });
    if (root.ReportScreen && typeof root.ReportScreen.redraw === "function") root.ReportScreen.redraw();
    if (!silent && root.ReportScreen && typeof root.ReportScreen.toast === "function") root.ReportScreen.toast(COPY.undoToast, 3600);
    return true;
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
  var current = null;   // 지금 보이는 화면: { screen: "ready" | "ask" | "done", stat, site, target }
  var opened = false;   // 이번 안내에서 탈퇴 화면 열기를 눌렀는지
  var opens = 0;        // 이번 안내에서 사이트를 연 횟수 (1번: 로그인하러, 2번부터: 탈퇴 화면으로)
  var leftAt = 0;       // 탈퇴 화면 열기를 누른 시각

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
      direct: "사이트에 로그인하고 돌아오면 탈퇴 화면으로 바로 보내 드려요. 마지막 탈퇴 버튼은 직접 눌러 주세요.",
      ai: "AI가 공식 안내에서 찾은 탈퇴 화면이에요. 로그인하고 돌아오면 바로 보내 드려요. 마지막 탈퇴 버튼은 직접 눌러 주세요.",
      home: "탈퇴 화면 주소는 찾지 못했어요. 공식 사이트에서 아래 순서로 가 보세요.",
      search: "목록에 없는 사이트예요. 검색 결과에서 공식 탈퇴 안내를 찾아 주세요."
    }[target.kind];
    if (target.kind === "home" && !(target.steps && target.steps.length)) {
      lead = "탈퇴 화면 주소는 찾지 못했어요. 공식 사이트에서 회원정보나 설정 메뉴를 찾아 주세요.";
    }
    var found = target.kind === "direct" || target.kind === "ai";
    var openLabel = found
      ? (opens === 0 ? COPY.goSite : COPY.goWithdraw)
      : { home: "공식 사이트 열기", search: "탈퇴 방법 검색하기" }[target.kind];
    var hint = found
      ? (opens === 0 ? COPY.afterLogin : COPY.afterGo)
      : "새 탭에서 탈퇴를 마치고 이 화면으로 돌아와 주세요.";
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
      // "이 창으로 돌아와"를 진하게: 사용자가 새 탭에서 길을 잃지 않게 가장 중요한 부분이에요
      '<p class="wd-hint' + (found ? " on" : "") + '" id="wd-hint">' +
        esc(hint).replace(/이 창으로 돌아와서?/, function (m) { return "<strong>" + m + "</strong>"; }) + "</p>" +
      '<div class="wd-actions">' +
        '<button type="button" class="btn" data-wd="done">탈퇴를 마쳤어요</button>' +
        '<button type="button" class="btn wd-ghost" data-wd="cancel">나중에 할게요</button>' +
      "</div>" +
      (meta ? '<p class="wd-meta">' + meta + "</p>" : "")
    );

    if (opened) sheet().querySelector(".wd-hint").classList.add("on");
    current = { screen: "ready", stat: stat, site: site, target: target };

    sheet().onclick = function (e) {
      var b = e.target.closest("[data-wd]");
      if (!b) return;
      if (b.dataset.wd === "open") {
        sheet().querySelector(".wd-hint").classList.add("on");
        opened = true;
        opens += 1;
        leftAt = Date.now();
        track("withdraw_click", { domain: stat.domain, kind: target.kind, url: target.url, via: opens === 1 ? "first" : "again" });
        if (found) b.textContent = COPY.goWithdraw; // 돌아와서 누를 버튼 이름과 맞춰요
      }
      if (b.dataset.wd === "cancel") close();
      if (b.dataset.wd === "done") finish(stat, site, target, "button");
    };
  }

  /** 탈퇴 완료를 기록하고 완료 화면으로 가요 */
  function finish(stat, site, target, via) {
    saveRecord(buildRecord(stat, site));
    track("withdraw_done", { domain: stat.domain, kind: target.kind, via: via, url: target.url });
    if (root.ReportScreen && typeof root.ReportScreen.redraw === "function") root.ReportScreen.redraw();
    showDone(stat, target, site);
  }

  /** 로그인하러 사이트에 갔다가 돌아왔을 때: 탈퇴 화면으로 바로 보내요 */
  function showGo(stat, site, target) {
    current = { screen: "go", stat: stat, site: site, target: target };
    render(
      '<div class="wd-center">' +
        '<h2 class="wd-title" id="wd-title">' + esc(COPY.goTitle) + "</h2>" +
        '<p class="wd-lead">' + esc(COPY.goLead) + "</p>" +
      "</div>" +
      '<a class="btn btn-primary wd-open" href="' + esc(target.url) + '" target="_blank" rel="noopener noreferrer" data-wd="go">' + esc(COPY.goWithdraw) + "</a>" +
      '<div class="wd-actions">' +
        '<button type="button" class="btn" data-wd="already">' + esc(COPY.goAlreadyDone) + "</button>" +
        '<button type="button" class="btn wd-ghost" data-wd="later">' + esc(COPY.goLater) + "</button>" +
      "</div>"
    );
    sheet().onclick = function (e) {
      var b = e.target.closest("[data-wd]");
      if (!b) return;
      if (b.dataset.wd === "go") {
        opens += 1;
        track("withdraw_click", { domain: stat.domain, kind: target.kind, url: target.url, via: "go_screen" });
        showReady(stat, site, target);
        leftAt = Date.now();
      }
      if (b.dataset.wd === "already") finish(stat, site, target, "go_screen");
      if (b.dataset.wd === "later") close();
    };
  }

  /** 새 탭에서 돌아왔을 때 묻는 화면 */
  function showAsk(stat, site, target) {
    current = { screen: "ask", stat: stat, site: site, target: target };
    render(
      '<div class="wd-center">' +
        '<h2 class="wd-title" id="wd-title">' + esc(COPY.askTitle) + "</h2>" +
        '<p class="wd-lead">' + esc(COPY.askLead) + "</p>" +
      "</div>" +
      '<div class="wd-actions">' +
        '<button type="button" class="btn btn-primary" data-wd="yes">' + esc(COPY.askYes) + "</button>" +
        (target.url
          ? '<a class="btn" href="' + esc(target.url) + '" target="_blank" rel="noopener noreferrer" data-wd="reopen">' +
            esc(target.kind === "direct" || target.kind === "ai" ? COPY.askReopen : COPY.askReopenHome) + "</a>"
          : "") +
        '<button type="button" class="btn" data-wd="no">' + esc(COPY.askNo) + "</button>" +
      "</div>"
    );
    sheet().onclick = function (e) {
      var b = e.target.closest("[data-wd]");
      if (!b) return;
      if (b.dataset.wd === "yes") finish(stat, site, target, "return_popup");
      if (b.dataset.wd === "reopen") {
        // 새 탭은 링크가 열어요. 이 창은 안내 화면으로 돌려 두고, 다시 돌아오면 또 물어요
        opens += 1;
        track("withdraw_click", { domain: stat.domain, kind: target.kind, via: "reopen", url: target.url });
        showReady(stat, site, target);
        leftAt = Date.now();
      }
      if (b.dataset.wd === "no") {
        leftAt = 0; // 다시 다른 탭에 다녀올 때만 또 물어요 (창을 누르기만 해서는 안 물어요)
        showReady(stat, site, target);
      }
    };
  }

  /**
   * 돌아왔을 때 물어볼지 정해요 (테스트 가능).
   * 탈퇴 화면을 연 뒤, 안내 화면이 열린 채로, 3초 넘게 다른 탭에 있다 왔을 때만 물어요.
   */
  function shouldAsk(state) {
    return !!(state && state.visible && state.modalOpen && state.screen === "ready" && state.opened &&
      state.leftAt && state.now - state.leftAt > 3000);
  }

  function onReturn() {
    if (!current) return;
    if (document.visibilityState === "hidden") {
      if (opened) leftAt = Date.now(); // 다른 탭으로 간 시각
      return;
    }
    var ask = shouldAsk({
      visible: document.visibilityState === "visible",
      modalOpen: !!(el && !el.hidden),
      screen: current.screen,
      opened: opened,
      leftAt: leftAt,
      now: Date.now()
    });
    if (!ask) return;
    var t = current.target;
    var found = t.kind === "direct" || t.kind === "ai";
    // 처음 다녀온 거면 로그인만 했을 수 있어요 → 탈퇴 화면으로 바로 보내는 화면, 그다음부터는 마쳤는지 물어요
    if (found && opens === 1) showGo(current.stat, current.site, t);
    else showAsk(current.stat, current.site, t);
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onReturn);
    root.addEventListener && root.addEventListener("focus", onReturn);
  }

  function hostOf(url) {
    try { return new URL(url).hostname; } catch (e) { return url; }
  }

  function showDone(stat, target, site) {
    current = { screen: "done" };
    render(
      '<div class="wd-center">' +
        '<svg class="wd-check" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M14 24l7 7 13-14"/></svg>' +
        '<span class="badge badge-done">탈퇴 완료</span>' +
        '<h2 class="wd-title" id="wd-title">' + esc(stat.name) + " 탈퇴를 기록했어요</h2>" +
      "</div>" +
      '<div class="wd-note"><strong>광고 메일이 끊겼는지 확인해요</strong>' +
        "<p>내일부터 레포트에서 " + esc(stat.name) + " 메일이 또 왔는지 세어서 보여 드릴게요. 메일이 또 오면 다시 탈퇴할 수 있게 알려 드려요.</p></div>" +
      '<div class="wd-note wd-feedback" id="wd-feedback"><strong>' + esc(COPY.feedbackTitle) + "</strong>" +
        '<div class="wd-actions">' +
          '<button type="button" class="btn" data-wd="fb-ok">' + esc(COPY.feedbackOk) + "</button>" +
          '<button type="button" class="btn" data-wd="fb-different">' + esc(COPY.feedbackDifferent) + "</button>" +
        "</div></div>" +
      '<button type="button" class="btn btn-primary wd-open" data-wd="back">레포트로 돌아가기</button>' +
      '<button type="button" class="link-btn wd-undo" data-wd="undo">' + esc(COPY.undoBack) + "</button>"
    );
    sheet().onclick = function (e) {
      var b = e.target.closest("[data-wd]");
      if (!b) return;
      if (b.dataset.wd === "back") close();
      if (b.dataset.wd === "undo") {
        undoRecord(stat.domain, "done_screen", true);
        leftAt = 0;
        showReady(stat, site, target);
        return;
      }
      var box = document.getElementById("wd-feedback");
      var send = function (result) {
        track("route_feedback", {
          domain: stat.domain,
          kind: (target && target.kind) || "",
          url: (target && target.url) || "",
          result: result
        });
        box.innerHTML = "<p>" + esc(COPY.feedbackThanks) + "</p>";
      };
      if (b.dataset.wd === "fb-ok") send("ok");
      if (b.dataset.wd === "fb-different") {
        box.innerHTML = "<strong>" + esc(COPY.reasonTitle) + "</strong>" +
          '<div class="wd-reasons">' + COPY.reasons.map(function (r) {
            return '<button type="button" class="btn" data-wd="reason" data-reason="' + esc(r.id) + '">' + esc(r.label) + "</button>";
          }).join("") + "</div>";
      }
      if (b.dataset.wd === "reason") send(b.dataset.reason);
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
    current = null;
    opened = false;
    opens = 0;
    leftAt = 0;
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
    current = null;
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
    shouldAsk: shouldAsk,
    undo: undoRecord,
    removeRecord: removeRecord,
    COPY: COPY,
    buildRecord: buildRecord,
    mergeRecords: mergeRecords,
    todayYmd: todayYmd
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WithdrawFlow = api;
})(this);

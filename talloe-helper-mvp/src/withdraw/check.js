/*
 * 탈퇴 확인 (와이어프레임 6번 "탈퇴가 잘 됐는지 확인하기", 담당: 태린)
 *
 * 탈퇴를 기록한 다음 날부터, 그 사이트에서 메일이 또 왔는지 세요.
 *   - Gmail로 로그인했으면: Gmail에 "from:사이트 after:탈퇴 다음 날" 로 물어봐요 (메일 목록만, 본문 X)
 *   - 샘플 데이터면: 레포트 입력 메일 중 탈퇴 다음 날 이후 것을 세요
 * 결과는 탈퇴 기록(localStorage "withdrawRecords")의 mailsAfter, checkedAt 에 저장하고
 * ReportScreen.redraw() 로 레포트에 보여 줘요.
 *
 * 레포트 행 표시 (describe)
 *   wait  탈퇴한 당일      → "내일부터 메일이 끊겼는지 확인해요"
 *   ok    탈퇴 후 0통      → "탈퇴 후 메일 0통 · 잘 끊겼어요"
 *   still 탈퇴 후 1통 이상 → "탈퇴 후에도 메일 N통 · 탈퇴가 됐는지 확인해 주세요" + [탈퇴] 다시 열림
 */
(function (root) {
  "use strict";

  var RECORD_KEY = "withdrawRecords";
  var GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";
  var MAX_COUNT = 100;

  function ymd(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** "2026-12-17" → 그다음 날 0시 (로컬) */
  function dayAfter(withdrawnAt) {
    var p = withdrawnAt.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2] + 1);
  }

  /** 레포트 행에 보일 내용 */
  function describe(record, today) {
    var t = today || ymd();
    if (!record || !record.withdrawnAt || t <= record.withdrawnAt) {
      return { status: "wait", label: "탈퇴 완료", badge: "badge-done", reason: "내일부터 메일이 끊겼는지 확인해요", retry: false };
    }
    if (record.mailsAfter === 0) {
      return { status: "ok", label: "탈퇴 완료", badge: "badge-done", reason: "탈퇴 후 메일 0통 · 잘 끊겼어요", retry: false };
    }
    if (typeof record.mailsAfter === "number" && record.mailsAfter > 0) {
      var n = record.mailsAfter >= MAX_COUNT ? MAX_COUNT + "통 넘게" : record.mailsAfter + "통";
      return { status: "still", label: "확인 필요", badge: "badge-mid", reason: "탈퇴 후에도 메일 " + n + " · 탈퇴가 됐는지 확인해 주세요", retry: true };
    }
    return { status: "checking", label: "탈퇴 완료", badge: "badge-done", reason: "탈퇴 후 메일을 확인하고 있어요", retry: false };
  }

  /** 샘플 데이터용: 입력 메일 중 탈퇴 다음 날 이후, 같은 사이트에서 온 것 */
  function countFromMessages(messages, record, normalize, sites) {
    var since = dayAfter(record.withdrawnAt);
    return (messages || []).filter(function (m) {
      var host = (String(m.from || "").match(/@([^>\s]+)/) || [])[1];
      if (!host || new Date(m.date) < since) return false;
      var d = normalize ? normalize(host.toLowerCase(), sites || []).domain : host.toLowerCase();
      return d === record.domain;
    }).length;
  }

  /** Gmail에 물어봐요. 메일 id 목록만 받아서 개수만 세요 */
  function countFromGmail(token, record, fetchImpl) {
    var f = fetchImpl || root.fetch.bind(root);
    var q = "from:" + record.domain + " after:" + Math.floor(dayAfter(record.withdrawnAt).getTime() / 1000) + " -in:sent";
    var url = GMAIL_API + "/messages?q=" + encodeURIComponent(q) + "&maxResults=" + MAX_COUNT;
    return f(url, { headers: { Authorization: "Bearer " + token } }).then(function (res) {
      if (res.status === 401) throw new Error("TOKEN_EXPIRED");
      if (!res.ok) throw new Error("GMAIL_" + res.status);
      return res.json();
    }).then(function (data) {
      return (data.messages || []).length;
    });
  }

  function loadRecords() {
    try {
      var list = JSON.parse(root.localStorage.getItem(RECORD_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecords(list) {
    try { root.localStorage.setItem(RECORD_KEY, JSON.stringify(list)); } catch (e) { /* 넘어가요 */ }
  }

  /**
   * 탈퇴 다음 날이 지난 기록마다 메일 수를 세서 저장해요. 하루에 한 번만 Gmail에 물어봐요.
   * @param {{token?: string, input?: object, sites?: object[], today?: string, fetchImpl?: Function}} opts
   */
  function run(opts) {
    opts = opts || {};
    var today = opts.today || ymd();
    var normalize = root.WeeklyReportBuilder && root.WeeklyReportBuilder.normalizeDomain;
    var list = loadRecords();
    var todo = list.filter(function (r) {
      return r.withdrawnAt && today > r.withdrawnAt && (opts.force || r.checkedAt !== today);
    });
    if (!todo.length) return Promise.resolve(list);

    return Promise.all(todo.map(function (r) {
      var counting = opts.token
        ? countFromGmail(opts.token, r, opts.fetchImpl)
        : Promise.resolve(countFromMessages(opts.input && opts.input.messages, r, normalize, opts.sites));
      return counting.then(function (n) {
        r.mailsAfter = n;
        r.checkedAt = today;
      }).catch(function () { /* 이번엔 못 셌어요. 다음에 다시 세요 */ });
    })).then(function () {
      saveRecords(list);
      if (root.ReportScreen && typeof root.ReportScreen.redraw === "function") root.ReportScreen.redraw();
      return list;
    });
  }

  var api = { describe: describe, run: run, countFromMessages: countFromMessages, countFromGmail: countFromGmail, dayAfter: dayAfter };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WithdrawCheck = api;
})(this);

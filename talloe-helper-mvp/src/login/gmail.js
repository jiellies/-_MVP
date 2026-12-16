/*
 * Gmail 연결
 *
 * GmailAuth   구글 로그인 창을 띄워 Gmail 읽기 권한(gmail.readonly) 토큰을 받아요.
 *             토큰은 이 탭의 sessionStorage에만 두고, 탭을 닫으면 사라져요.
 * GmailSource 토큰으로 Gmail API를 불러, 주간 레포트 입력(report.js의 buildWeeklyReport 입력)을 만들어요.
 *             메일마다 "보낸 사람, 날짜, 라벨"만 받아요 (format=metadata). 본문은 요청하지 않아요.
 *
 * 서버가 없어요. 모든 요청은 사용자 브라우저에서 구글로 바로 가요.
 */
(function (root) {
  "use strict";

  var SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
  var API = "https://gmail.googleapis.com/gmail/v1/users/me";
  var TOKEN_KEY = "gmailToken";
  var MAX_MESSAGES = 2000; // 2주치가 이보다 많으면 최근 것부터 여기까지만 세요
  var CONCURRENCY = 8;

  // 사람끼리 주고받는 메일 주소는 "사이트"가 아니라서 빼요
  var PERSONAL_DOMAINS = [
    "gmail.com", "googlemail.com", "naver.com", "daum.net", "hanmail.net", "kakao.com",
    "nate.com", "hotmail.com", "outlook.com", "live.com", "icloud.com", "me.com", "yahoo.com"
  ];

  /* ---------- 로그인 ---------- */

  var GmailAuth = {
    SCOPE: SCOPE,

    /** 구글 로그인 창을 띄워요. 성공하면 토큰 문자열을 돌려줘요. */
    signIn: function (clientId) {
      return new Promise(function (resolve, reject) {
        var g = root.google && root.google.accounts && root.google.accounts.oauth2;
        if (!clientId || clientId.indexOf("여기에") === 0) return reject(new Error("NO_CLIENT_ID"));
        if (!g) return reject(new Error("GIS_NOT_LOADED"));
        var client = g.initTokenClient({
          client_id: clientId,
          scope: SCOPE,
          callback: function (res) {
            if (res.error) return reject(new Error(res.error));
            if (!g.hasGrantedAllScopes(res, SCOPE)) return reject(new Error("SCOPE_DENIED"));
            GmailAuth.saveToken(res.access_token, Number(res.expires_in) || 3600);
            resolve(res.access_token);
          },
          error_callback: function (err) {
            reject(new Error((err && err.type) || "POPUP_FAILED"));
          }
        });
        client.requestAccessToken();
      });
    },

    saveToken: function (token, expiresInSec) {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({
        token: token,
        expiresAt: Date.now() + (expiresInSec - 60) * 1000
      }));
    },

    /** 아직 쓸 수 있는 토큰이 있으면 돌려주고, 없으면 null */
    loadToken: function () {
      try {
        var saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "null");
        if (saved && saved.token && saved.expiresAt > Date.now()) return saved.token;
      } catch (e) { /* 무시 */ }
      return null;
    },

    signOut: function () {
      var token = GmailAuth.loadToken();
      sessionStorage.removeItem(TOKEN_KEY);
      var g = root.google && root.google.accounts && root.google.accounts.oauth2;
      if (token && g) g.revoke(token, function () {});
    }
  };

  /* ---------- 메일 세기 ---------- */

  function lastMonday(today) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
    return d;
  }

  function iso(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function sec(d) { return Math.floor(d.getTime() / 1000); }

  function makeApi(token, fetchImpl) {
    var f = fetchImpl || root.fetch.bind(root);
    return function (path, params) {
      var qs = Object.keys(params || {}).map(function (k) {
        var v = params[k];
        return [].concat(v).map(function (x) { return encodeURIComponent(k) + "=" + encodeURIComponent(x); }).join("&");
      }).join("&");
      return f(API + path + (qs ? "?" + qs : ""), { headers: { Authorization: "Bearer " + token } })
        .then(function (res) {
          if (res.status === 401) throw new Error("TOKEN_EXPIRED");
          if (!res.ok) throw new Error("GMAIL_" + res.status);
          return res.json();
        });
    };
  }

  // 메일 id 목록 (여러 쪽이면 이어서 받아요)
  function listIds(api, q, limit) {
    var ids = [];
    function page(token) {
      var params = { q: q, maxResults: 500 };
      if (token) params.pageToken = token;
      return api("/messages", params).then(function (res) {
        (res.messages || []).forEach(function (m) { if (ids.length < limit) ids.push(m.id); });
        if (res.nextPageToken && ids.length < limit) return page(res.nextPageToken);
        return ids;
      });
    }
    return page(null);
  }

  // 한 번에 CONCURRENCY개씩 나눠서 처리
  function mapLimit(items, limit, fn, onEach) {
    var out = new Array(items.length);
    var next = 0;
    var done = 0;
    function worker() {
      if (next >= items.length) return Promise.resolve();
      var i = next++;
      return fn(items[i]).then(function (v) {
        out[i] = v;
        done++;
        if (onEach) onEach(done, items.length);
        return worker();
      });
    }
    var workers = [];
    for (var w = 0; w < Math.min(limit, items.length); w++) workers.push(worker());
    return Promise.all(workers).then(function () { return out; });
  }

  function header(msg, name) {
    var hs = (msg.payload && msg.payload.headers) || [];
    for (var i = 0; i < hs.length; i++) if (hs[i].name.toLowerCase() === name) return hs[i].value;
    return "";
  }

  function domainOfFrom(from) {
    var m = String(from).match(/@([^>\s]+)/);
    return m ? m[1].toLowerCase() : "";
  }

  function isPersonal(host) {
    return PERSONAL_DOMAINS.some(function (d) { return host === d || host.endsWith("." + d); });
  }

  /**
   * 지난주(월~일)와 그 전 주 메일을 읽어서 주간 레포트 입력을 만들어요.
   * @param {string} token
   * @param {object} [opts] { today, onProgress(text), fetchImpl, sites, normalizeDomain }
   */
  function fetchInput(token, opts) {
    opts = opts || {};
    var api = makeApi(token, opts.fetchImpl);
    var progress = opts.onProgress || function () {};
    var weekStart = lastMonday(opts.today || new Date());
    var from = new Date(weekStart); from.setDate(from.getDate() - 7);
    var to = new Date(weekStart); to.setDate(to.getDate() + 7);
    var q = "after:" + sec(from) + " before:" + sec(to) + " -in:sent -in:chats";

    progress("메일 목록을 가져오고 있어요");
    return listIds(api, q, MAX_MESSAGES)
      .then(function (ids) {
        return mapLimit(ids, CONCURRENCY, function (id) {
          return api("/messages/" + id, { format: "metadata", metadataHeaders: ["From"] });
        }, function (n, total) {
          if (n % 10 === 0 || n === total) progress("메일 " + total + "통 중 " + n + "통 확인했어요");
        });
      })
      .then(function (msgs) {
        var messages = msgs
          .map(function (m) {
            return { from: header(m, "from"), date: new Date(Number(m.internalDate)).toISOString(), labels: m.labelIds || [] };
          })
          .filter(function (m) {
            var host = domainOfFrom(m.from);
            return host && !isPersonal(host);
          });
        return fetchLastActivity(api, messages, opts, progress).then(function (lastActivity) {
          return { weekStart: iso(weekStart), messages: messages, lastActivity: lastActivity };
        });
      });
  }

  /*
   * 사이트마다 "광고가 아닌 메일(주문, 로그인 알림 등)"이 1년 안에 마지막으로 온 날을 찾아요.
   * 위험도 계산의 "이용 기록"에 써요. 사이트당 요청 1~2번이에요.
   */
  function fetchLastActivity(api, messages, opts, progress) {
    var normalize = opts.normalizeDomain || (root.WeeklyReportBuilder && root.WeeklyReportBuilder.normalizeDomain);
    var sites = opts.sites || [];
    var domains = {};
    messages.forEach(function (m) {
      var host = domainOfFrom(m.from);
      var d = normalize ? normalize(host, sites).domain : host;
      domains[d] = true;
    });
    var list = Object.keys(domains);
    var result = {};
    progress("사이트별 이용 기록을 확인하고 있어요");
    return mapLimit(list, CONCURRENCY, function (d) {
      var q = "from:" + d + " newer_than:1y -category:promotions -in:sent";
      return api("/messages", { q: q, maxResults: 1 }).then(function (res) {
        var first = res.messages && res.messages[0];
        if (!first) return null;
        return api("/messages/" + first.id, { format: "minimal" }).then(function (m) {
          result[d] = iso(new Date(Number(m.internalDate)));
        });
      });
    }).then(function () { return result; });
  }

  var GmailSource = { fetchInput: fetchInput, lastMonday: lastMonday, PERSONAL_DOMAINS: PERSONAL_DOMAINS };

  if (typeof module !== "undefined" && module.exports) module.exports = { GmailAuth: GmailAuth, GmailSource: GmailSource };
  else { root.GmailAuth = GmailAuth; root.GmailSource = GmailSource; }
})(this);

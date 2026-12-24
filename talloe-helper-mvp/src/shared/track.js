/*
 * 사용 기록 (지표 세기용)
 *
 * 팀이 지표(활성화율, AI 안내 정확도 등)를 셀 수 있게, 사용자가 한 일을 서버로 보내요.
 * 서버(/api/track)는 받은 기록을 구글 시트에 한 줄씩 적어요. 설정: docs/track-setup.md
 *
 * 보내는 것: 이벤트 이름, 시각, 익명 번호(이 브라우저에서 만든 무작위 번호), 사이트 도메인, 화면 종류
 * 보내지 않는 것: 이메일 주소, 이름, 메일 제목·본문, 비밀번호
 *
 * 이벤트 (docs/schema.md 7번)
 *   visit             로그인 화면이나 레포트 화면을 열었어요
 *   mail_connected    Gmail 연동이 끝나 실제 레포트가 나왔어요
 *   withdraw_click    탈퇴 화면(또는 공식 사이트) 열기를 눌렀어요      domain, kind, url
 *   withdraw_done     "탈퇴를 마쳤어요"를 눌렀어요                       domain, kind, via, url
 *   route_feedback    안내한 경로가 맞았는지 답했어요                    domain, kind, url, result: "ok" | "different"
 *   withdraw_undo     "탈퇴 안 했어요"로 탈퇴 완료를 되돌렸어요             domain, via
 */
(function (root) {
  "use strict";

  var ID_KEY = "anonId";
  var API_URL = root.TRACK_API_URL || "/api/track";

  function randomId() {
    if (root.crypto && typeof root.crypto.randomUUID === "function") return root.crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function anonId() {
    try {
      var id = root.localStorage.getItem(ID_KEY);
      if (!id) {
        id = randomId();
        root.localStorage.setItem(ID_KEY, id);
      }
      return id;
    } catch (e) {
      return "no-storage";
    }
  }

  var ALLOWED = ["visit", "mail_connected", "withdraw_click", "withdraw_done", "route_feedback", "withdraw_undo"];

  /** 보낼 한 줄을 만들어요 (테스트 가능). 허용하지 않은 이벤트나 값은 버려요. */
  function buildEvent(name, props, ctx) {
    if (ALLOWED.indexOf(name) === -1) return null;
    props = props || {};
    ctx = ctx || {};
    return {
      event: name,
      at: (ctx.now || new Date()).toISOString(),
      anonId: ctx.anonId || "",
      page: ctx.page || "",
      sample: !!props.sample,
      domain: typeof props.domain === "string" ? props.domain.slice(0, 100) : "",
      kind: typeof props.kind === "string" ? props.kind.slice(0, 20) : "",
      via: typeof props.via === "string" ? props.via.slice(0, 20) : "",
      result: typeof props.result === "string" ? props.result.slice(0, 20) : "",
      // 안내한 탈퇴 화면 주소. AI가 찾은 주소에 "됐어요"가 쌓이면 확인된 주소로 옮겨요 (출시 후 '누적 탈퇴 경로')
      url: typeof props.url === "string" && /^https:\/\//.test(props.url) ? props.url.slice(0, 300) : ""
    };
  }

  function pageName() {
    var p = (root.location && root.location.pathname) || "";
    if (p.indexOf("/report/") !== -1) return "report";
    if (p.indexOf("/login/") !== -1) return "login";
    return p;
  }

  /** 기록을 보내요. 실패해도 화면은 그대로 둬요. */
  function event(name, props) {
    var row = buildEvent(name, props, { anonId: anonId(), page: pageName() });
    if (!row) return;
    if (!root.location || root.location.protocol === "file:") return;
    var body = JSON.stringify(row);
    try {
      // 페이지를 떠나는 순간에도 보내지도록 sendBeacon을 먼저 써요
      if (root.navigator && typeof root.navigator.sendBeacon === "function") {
        var ok = root.navigator.sendBeacon(API_URL, new Blob([body], { type: "application/json" }));
        if (ok) return;
      }
      if (typeof fetch === "function") {
        fetch(API_URL, { method: "POST", headers: { "content-type": "application/json" }, body: body, keepalive: true })
          .catch(function () { /* 기록 실패는 무시해요 */ });
      }
    } catch (e) { /* 기록 실패는 무시해요 */ }
  }

  var api = { event: event, buildEvent: buildEvent, ALLOWED: ALLOWED };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Track = api;
})(this);

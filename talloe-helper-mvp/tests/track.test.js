// 실행: node --test talloe-helper-mvp/tests/track.test.js
const test = require("node:test");
const assert = require("node:assert");
const { buildEvent } = require("../src/shared/track.js");
const { clean } = require("../api/track.js");
const { shouldAsk } = require("../src/withdraw/withdraw.js");

test("허용한 이벤트만 기록하고, 정해진 칸만 담아요", () => {
  assert.strictEqual(buildEvent("email", { email: "a@b.com" }), null);
  const row = buildEvent("withdraw_click", { domain: "coupang.com", kind: "direct", email: "a@b.com" },
    { anonId: "x1", page: "report", now: new Date("2026-12-23T00:00:00Z") });
  assert.deepStrictEqual(Object.keys(row).sort(), ["anonId", "at", "domain", "event", "kind", "page", "result", "sample", "url", "via"]);
  assert.strictEqual(row.domain, "coupang.com");
  assert.strictEqual(row.at, "2026-12-23T00:00:00.000Z");
  assert.ok(!JSON.stringify(row).includes("a@b.com"));
});

test("서버도 모르는 이벤트와 칸은 버려요", () => {
  assert.strictEqual(clean({ event: "hack" }), null);
  const row = clean({ event: "withdraw_done", domain: "coupang.com", email: "a@b.com", via: "button" });
  assert.strictEqual(row.via, "button");
  assert.strictEqual(row.email, undefined);
});

test("탈퇴 화면을 열고 3초 넘게 다른 탭에 있다 돌아왔을 때만 물어봐요", () => {
  const base = { visible: true, modalOpen: true, screen: "ready", opened: true, leftAt: 1000, now: 10000 };
  assert.strictEqual(shouldAsk(base), true);
  assert.strictEqual(shouldAsk({ ...base, opened: false }), false);
  assert.strictEqual(shouldAsk({ ...base, modalOpen: false }), false);
  assert.strictEqual(shouldAsk({ ...base, screen: "done" }), false);
  assert.strictEqual(shouldAsk({ ...base, now: 2500 }), false);
});

test("잘못 누른 탈퇴 기록은 그 사이트 것만 지워요", () => {
  const { removeRecord } = require("../src/withdraw/withdraw.js");
  const list = [{ domain: "coupang.com" }, { domain: "musinsa.com" }];
  assert.deepStrictEqual(removeRecord(list, "coupang.com"), [{ domain: "musinsa.com" }]);
});

test("되돌리기도 기록해요", () => {
  assert.strictEqual(clean({ event: "withdraw_undo", domain: "coupang.com", via: "report_row" }).via, "report_row");
});

test("안내한 주소도 기록해요 (https만)", () => {
  assert.strictEqual(buildEvent("route_feedback", { url: "https://a.com/x" }).url, "https://a.com/x");
  assert.strictEqual(buildEvent("route_feedback", { url: "javascript:alert(1)" }).url, "");
  assert.strictEqual(clean({ event: "route_feedback", url: "https://a.com/x" }).url, "https://a.com/x");
});

test("새로 확인한 탈퇴 주소가 들어 있어요", () => {
  const { VERIFIED_WITHDRAW_URLS: v } = require("../src/withdraw/withdraw-urls.js");
  ["coupang.com", "pinterest.com", "skyscanner.com", "shopcider.com", "klook.com", "spotify.com", "mentimeter.com"].forEach((d) => {
    assert.ok(v[d] && v[d].url.startsWith("https://"), d);
  });
});

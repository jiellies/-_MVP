// 실행: node --test talloe-helper-mvp/tests/check.test.js
const test = require("node:test");
const assert = require("node:assert");
const { describe, countFromMessages, countFromGmail, dayAfter } = require("../src/withdraw/check.js");
const { normalizeDomain } = require("../src/report/report.js");

test("탈퇴한 당일은 기다리고, 다음 날부터 결과를 보여 줘요", () => {
  assert.strictEqual(describe({ withdrawnAt: "2026-12-17", mailsAfter: null }, "2026-12-17").status, "wait");
  assert.strictEqual(describe({ withdrawnAt: "2026-12-17", mailsAfter: null }, "2026-12-18").status, "checking");
  const ok = describe({ withdrawnAt: "2026-12-17", mailsAfter: 0 }, "2026-12-20");
  assert.strictEqual(ok.status, "ok");
  assert.match(ok.reason, /0통/);
  const still = describe({ withdrawnAt: "2026-12-17", mailsAfter: 3 }, "2026-12-20");
  assert.strictEqual(still.status, "still");
  assert.strictEqual(still.retry, true);
  assert.strictEqual(still.badge, "badge-mid");
});

test("샘플 메일 중 탈퇴 다음 날 이후, 같은 사이트 메일만 세요", () => {
  const msgs = [
    { from: "쿠팡 <a@email.coupang.com>", date: new Date(2026, 11, 17, 20).toISOString() }, // 탈퇴 당일 → 안 셈
    { from: "쿠팡 <a@email.coupang.com>", date: new Date(2026, 11, 18, 9).toISOString() },  // 다음 날 → 셈
    { from: "무신사 <a@musinsa.com>", date: new Date(2026, 11, 19, 9).toISOString() }        // 다른 사이트
  ];
  const n = countFromMessages(msgs, { domain: "coupang.com", withdrawnAt: "2026-12-17" }, normalizeDomain, [{ domains: ["coupang.com"] }]);
  assert.strictEqual(n, 1);
});

test("Gmail에는 '사이트 + 탈퇴 다음 날 이후'로 물어보고 개수만 세요", async () => {
  let asked = "";
  const fakeFetch = async (url, opts) => {
    asked = decodeURIComponent(url);
    assert.strictEqual(opts.headers.Authorization, "Bearer tok");
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: "1" }, { id: "2" }] }) };
  };
  const n = await countFromGmail("tok", { domain: "coupang.com", withdrawnAt: "2026-12-17" }, fakeFetch);
  assert.strictEqual(n, 2);
  assert.match(asked, /from:coupang\.com after:\d+ -in:sent/);
  assert.match(asked, new RegExp("after:" + Math.floor(dayAfter("2026-12-17").getTime() / 1000)));
});

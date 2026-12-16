// 실행: node --test talloe-helper-mvp/tests/gmail.test.js
// 진짜 Gmail 대신 가짜 응답으로 "목록 받기 -> 메일마다 머리 정보 받기 -> 레포트 입력" 흐름을 확인해요.
const test = require("node:test");
const assert = require("node:assert");
const { GmailSource } = require("../src/login/gmail.js");
const { normalizeDomain, buildWeeklyReport } = require("../src/report/report.js");

const today = new Date("2026-12-16T12:00:00");
const ws = GmailSource.lastMonday(today); // 2026-12-07
const at = (days) => String(new Date(ws.getTime() + days * 86400000 + 3600000 * 10).getTime());

const MAILS = {
  m1: { from: "쿠팡 <news@email.coupang.com>", t: at(1), labels: ["CATEGORY_PROMOTIONS", "INBOX"] },
  m2: { from: "news@coupang.com", t: at(2), labels: ["CATEGORY_PROMOTIONS"] },
  m3: { from: "friend@gmail.com", t: at(2), labels: ["INBOX"] },
  m4: { from: "Shop <ad@shop.example.co.kr>", t: at(-3), labels: ["CATEGORY_PROMOTIONS"] },
  m5: { from: "order@coupang.com", t: at(3), labels: ["CATEGORY_UPDATES"] }
};

function fakeFetch(url, init) {
  assert.match(init.headers.Authorization, /^Bearer t0k$/);
  const u = new URL(url);
  const path = u.pathname.replace("/gmail/v1/users/me", "");
  let body;
  if (path === "/messages") {
    const q = u.searchParams.get("q");
    assert.ok(!u.searchParams.get("format"));
    if (q.startsWith("after:")) {
      body = u.searchParams.get("pageToken")
        ? { messages: [{ id: "m4" }, { id: "m5" }] }
        : { messages: [{ id: "m1" }, { id: "m2" }, { id: "m3" }], nextPageToken: "p2" };
    } else if (q.includes("from:coupang.com")) body = { messages: [{ id: "m5" }] };
    else body = {};
  } else {
    const id = path.split("/").pop();
    const fmt = u.searchParams.get("format");
    assert.ok(fmt === "metadata" || fmt === "minimal", "본문(full)은 요청하지 않아야 해요");
    const m = MAILS[id];
    body = { id, internalDate: m.t, labelIds: m.labels, payload: fmt === "metadata" ? { headers: [{ name: "From", value: m.from }] } : undefined };
  }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
}

test("Gmail 응답으로 레포트 입력을 만들고 개인 메일은 빼요", async () => {
  const input = await GmailSource.fetchInput("t0k", { today, fetchImpl: fakeFetch, normalizeDomain, sites: [] });
  assert.strictEqual(input.weekStart, "2026-12-07");
  assert.strictEqual(input.messages.length, 4); // gmail.com 친구 메일 제외
  assert.strictEqual(input.lastActivity["coupang.com"], "2026-12-10");
  const rep = buildWeeklyReport(input, []);
  assert.strictEqual(rep.totalMails, 3);
  assert.strictEqual(rep.sites[0].domain, "coupang.com");
  assert.strictEqual(rep.sites[0].mailCount, 3);
});

test("토큰이 만료되면 TOKEN_EXPIRED", async () => {
  const f = () => Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({}) });
  await assert.rejects(GmailSource.fetchInput("x", { today, fetchImpl: f, normalizeDomain }), /TOKEN_EXPIRED/);
});

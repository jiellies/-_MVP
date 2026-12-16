// 실행: node --test talloe-helper-mvp/tests/withdraw.test.js
const test = require("node:test");
const assert = require("node:assert");
const { resolveTarget, buildRecord, mergeRecords, todayYmd } = require("../src/withdraw/withdraw.js");
const { VERIFIED_WITHDRAW_URLS } = require("../src/withdraw/withdraw-urls.js");

const coupang = { id: "coupang", name: "쿠팡", domains: ["coupang.com"], homeUrl: "https://www.coupang.com", withdrawUrl: null, beforeWithdraw: "" };

test("확인된 탈퇴 주소가 있으면 탈퇴 화면으로 바로 보내요", () => {
  const t = resolveTarget({ domain: "coupang.com", name: "쿠팡" }, coupang, VERIFIED_WITHDRAW_URLS);
  assert.strictEqual(t.kind, "direct");
  assert.strictEqual(t.url, "https://login.coupang.com/login/secession.pang");
});

test("sites의 withdrawUrl도 탈퇴 화면으로 써요", () => {
  const site = { id: "x", name: "엑스", domains: ["x.com"], homeUrl: "https://x.com", withdrawUrl: "https://x.com/leave" };
  assert.strictEqual(resolveTarget({ domain: "x.com", name: "엑스" }, site, {}).url, "https://x.com/leave");
});

test("탈퇴 주소를 모르면 공식 사이트, 사이트 정보도 없으면 검색으로 보내요", () => {
  const home = resolveTarget({ domain: "musinsa.com", name: "무신사" }, { domains: ["musinsa.com"], homeUrl: "https://www.musinsa.com" }, {});
  assert.strictEqual(home.kind, "home");
  const search = resolveTarget({ domain: "unknown.kr", name: "unknown.kr" }, null, {});
  assert.strictEqual(search.kind, "search");
  assert.match(search.url, /google\.com\/search\?q=unknown\.kr/);
});

test("탈퇴 기록은 schema.md 5번 모양이고, 같은 사이트는 하나만 남아요", () => {
  const now = new Date(2026, 11, 17);
  const r = buildRecord({ domain: "coupang.com", siteId: "coupang", mailCount: 32 }, coupang, now);
  assert.deepStrictEqual(r, { siteId: "coupang", domain: "coupang.com", withdrawnAt: "2026-12-17", mailsBefore: 32, mailsAfter: null });
  const list = mergeRecords([{ siteId: "coupang", domain: "coupang.com", withdrawnAt: "2026-12-01" }, { siteId: "a", domain: "a.com" }], r);
  assert.strictEqual(list.length, 2);
  assert.strictEqual(list.filter((x) => x.siteId === "coupang")[0].withdrawnAt, "2026-12-17");
});

test("날짜는 로컬 날짜로 적어요", () => {
  assert.strictEqual(todayYmd(new Date(2026, 0, 5)), "2026-01-05");
});

const { applyAiResult } = require("../src/withdraw/withdraw.js");
const lib = require("../api/_withdraw-lib.js");

test("AI가 주소를 찾으면 'ai' 행선지로, 못 찾으면 원래 행선지에 메뉴 순서만 붙여요", () => {
  const home = { kind: "home", url: "https://www.musinsa.com", note: "" };
  const found = applyAiResult(home, { withdrawUrl: "https://www.musinsa.com/member/leave", steps: ["마이", "회원탈퇴"], sources: [] });
  assert.strictEqual(found.kind, "ai");
  assert.strictEqual(found.url, "https://www.musinsa.com/member/leave");
  const onlySteps = applyAiResult(home, { withdrawUrl: null, steps: ["마이", "설정", "회원탈퇴"] });
  assert.strictEqual(onlySteps.kind, "home");
  assert.deepStrictEqual(onlySteps.steps, ["마이", "설정", "회원탈퇴"]);
  assert.strictEqual(applyAiResult(home, null), home);
});

test("AI 결과에서 사이트 도메인 밖 주소는 버려요 (가짜 사이트 막기)", () => {
  const r = lib.normalizeResult({ withdrawUrl: "https://musinsa-leave.example.com/x", steps: ["a"] }, ["musinsa.com"]);
  assert.strictEqual(r.withdrawUrl, null);
  assert.strictEqual(lib.isOnSiteDomain("https://my.musinsa.com/leave", ["musinsa.com"]), true);
  assert.strictEqual(lib.isOnSiteDomain("http://www.musinsa.com/leave", ["musinsa.com"]), false);
  assert.strictEqual(lib.isOnSiteDomain("https://evilmusinsa.com/leave", ["musinsa.com"]), false);
});

test("AI 답에 글이 섞여 있어도 JSON을 꺼내요", () => {
  const j = lib.parseAiJson('찾았어요\n{"withdrawUrl": null, "steps": ["마이페이지"], "note": "", "sources": []}');
  assert.deepStrictEqual(j.steps, ["마이페이지"]);
  assert.strictEqual(lib.parseAiJson("모르겠어요"), null);
});

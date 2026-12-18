// 실행: node --test talloe-helper-mvp/tests/report.test.js
const test = require("node:test");
const assert = require("node:assert");
const { computeRisk } = require("../src/report/risk.js");
const { buildWeeklyReport, classifyByRisk, normalizeDomain, splitKept } = require("../src/report/report.js");
const { SAMPLE_SITES, buildSampleInput } = require("../src/report/sample-data.js");

const today = "2026-12-13";

test("위험도: 유출 이력 + 주소 저장 = 4점, 탈퇴 위험 높음", () => {
  const r = computeRisk({ lastActivityAt: "2026-12-01" }, { breach: { date: "2025-11" }, holds: ["주소"] }, today);
  assert.strictEqual(r.score, 4);
  assert.strictEqual(r.level, "high");
});

test("위험도: 기록 없음 2점 + 결제수단 1점 = 탈퇴 권장", () => {
  const r = computeRisk({ lastActivityAt: null }, { breach: null, holds: ["결제수단"] }, today);
  assert.strictEqual(r.score, 3);
  assert.strictEqual(r.level, "mid");
});

test("위험도: 6~11개월은 1점, 최근 이용은 0점", () => {
  assert.strictEqual(computeRisk({ lastActivityAt: "2026-05-01" }, null, today).score, 1);
  assert.strictEqual(computeRisk({ lastActivityAt: "2026-11-01" }, null, today).level, "low");
});

test("도메인: 하위 도메인은 합치고 co.kr은 세 칸 남김", () => {
  assert.strictEqual(normalizeDomain("email.coupang.com", SAMPLE_SITES).domain, "coupang.com");
  assert.strictEqual(normalizeDomain("news.shop.example.co.kr", []).domain, "example.co.kr");
});

test("레포트: 이번 주 메일만 세고, 많이 온 순서로 정렬", () => {
  const input = {
    weekStart: "2026-12-07",
    messages: [
      { from: "a@x.com", date: "2026-12-08T10:00:00", labels: ["CATEGORY_PROMOTIONS"] },
      { from: "b@y.com", date: "2026-12-08T10:00:00", labels: ["CATEGORY_PROMOTIONS"] },
      { from: "b@mail.y.com", date: "2026-12-09T10:00:00", labels: [] },
      { from: "b@y.com", date: "2026-12-02T10:00:00", labels: ["CATEGORY_PROMOTIONS"] },
      { from: "c@z.com", date: "2026-12-01T10:00:00", labels: ["CATEGORY_PROMOTIONS"] }
    ]
  };
  const rep = buildWeeklyReport(input, []);
  assert.strictEqual(rep.totalMails, 3);
  assert.strictEqual(rep.senderCount, 2);
  assert.deepStrictEqual(rep.sites.map((s) => s.domain), ["y.com", "x.com"]);
  assert.strictEqual(rep.sites[0].lastWeekCount, 1);
  assert.strictEqual(rep.sites[0].lastActivityAt, "2026-12-09");
  assert.strictEqual(rep.unusedMailCount, 1); // x.com은 이용 기록 없음
});

test("샘플 데이터: 세 단계가 모두 나오고 합이 맞음", () => {
  const input = buildSampleInput(new Date("2026-12-16T12:00:00"));
  const rep = buildWeeklyReport(input, SAMPLE_SITES);
  const { rows, groups } = classifyByRisk(rep, SAMPLE_SITES, computeRisk);
  assert.strictEqual(rows.length, rep.senderCount);
  assert.ok(groups.high.length && groups.mid.length && groups.low.length);
  for (let i = 1; i < rep.sites.length; i++) assert.ok(rep.sites[i - 1].mailCount >= rep.sites[i].mailCount);
});

test("탈퇴 필요 없음: 남겨 둔 사이트는 빠지고 순위를 다시 매김", () => {
  const rows = [
    { rank: 1, stat: { domain: "coupang.com", siteId: "coupang" } },
    { rank: 2, stat: { domain: "musinsa.com", siteId: "musinsa" } },
    { rank: 3, stat: { domain: "x.com", siteId: null } }
  ];
  const { active, kept } = splitKept(rows, [{ siteId: "coupang", domain: "coupang.com", keptAt: "2026-12-17" }]);
  assert.deepStrictEqual(active.map((r) => [r.stat.domain, r.rank]), [["musinsa.com", 1], ["x.com", 2]]);
  assert.strictEqual(kept.length, 1);
  assert.strictEqual(kept[0].keep.keptAt, "2026-12-17");
});

test("탈퇴 필요 없음: 도메인만 같아도 남겨 둔 것으로 보고, 탈퇴한 사이트는 목록에 둠", () => {
  const rows = [
    { rank: 1, stat: { domain: "x.com", siteId: null } },
    { rank: 2, stat: { domain: "coupang.com", siteId: "coupang" }, done: true }
  ];
  const keepList = [{ siteId: "x.com", domain: "x.com" }, { siteId: "coupang", domain: "coupang.com" }];
  const { active, kept } = splitKept(rows, keepList);
  assert.deepStrictEqual(kept.map((r) => r.stat.domain), ["x.com"]);
  assert.deepStrictEqual(active.map((r) => r.stat.domain), ["coupang.com"]);
});

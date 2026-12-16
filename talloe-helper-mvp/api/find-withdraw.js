/*
 * POST /api/find-withdraw  — AI가 사이트의 회원탈퇴 화면을 찾아요 (Vercel 서버 함수)
 *
 * 보내는 값: { name: "무신사", domains: ["musinsa.com"], homeUrl: "https://www.musinsa.com" }
 * 받는 값:   { withdrawUrl: "https://..." | null, steps: ["마이페이지", ...], note: "", sources: [...], checked: true|false }
 *
 * 준비: Vercel 프로젝트 환경 변수에 ANTHROPIC_API_KEY 를 넣어요. 키는 절대 깃허브에 올리지 않아요.
 * 사용자의 로그인 정보, 메일 내용은 보내지 않아요. 사이트 이름과 도메인만 보내요.
 */
"use strict";

var lib = require("./_withdraw-lib.js");

var MODEL = process.env.WITHDRAW_MODEL || "claude-haiku-5-5";

async function askClaude(site) {
  var messages = [{ role: "user", content: lib.buildPrompt(site) }];
  var text = "";
  // 웹 검색 도구는 서버에서 돌아요. 오래 걸리면 pause_turn으로 멈췄다가 이어서 해요 (최대 3번).
  for (var i = 0; i < 3; i++) {
    var r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1024,
        messages: messages,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }]
      })
    });
    if (!r.ok) throw new Error("AI_" + r.status);
    var data = await r.json();
    text = (data.content || []).filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join("");
    if (data.stop_reason !== "pause_turn") break;
    messages = messages.concat([{ role: "assistant", content: data.content }]);
  }
  return lib.parseAiJson(text);
}

/** 주소가 실제로 열리는지 확인해요. 로그인 화면으로 넘어가는 것도 괜찮아요 (로그인 후 돌아와요). */
async function urlLooksAlive(url, domains) {
  try {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, 5000);
    var r = await fetch(url, { method: "GET", redirect: "follow", signal: ctrl.signal, headers: { "user-agent": "Mozilla/5.0" } });
    clearTimeout(t);
    if (r.status === 404 || r.status === 410) return false;
    return lib.isOnSiteDomain(r.url, domains) || r.status < 400;
  } catch (e) {
    return null; // 확인 못 함 (사이트가 막는 경우)
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST_ONLY" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "NO_API_KEY" });

  var body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  var domains = Array.isArray(body.domains) ? body.domains.filter(function (d) { return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d); }).slice(0, 3) : [];
  var name = typeof body.name === "string" ? body.name.slice(0, 40) : "";
  if (!name || !domains.length) return res.status(400).json({ error: "BAD_INPUT" });
  var homeUrl = typeof body.homeUrl === "string" && lib.isOnSiteDomain(body.homeUrl, domains) ? body.homeUrl : "";

  try {
    var result = lib.normalizeResult(await askClaude({ name: name, domains: domains, homeUrl: homeUrl }), domains);
    var checked = false;
    if (result.withdrawUrl) {
      var alive = await urlLooksAlive(result.withdrawUrl, domains);
      if (alive === false) result.withdrawUrl = null; // 없는 주소면 버리고 메뉴 순서만 보여 줘요
      checked = alive === true;
    }
    res.setHeader("cache-control", "s-maxage=86400");
    return res.status(200).json(Object.assign(result, { checked: checked }));
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
};

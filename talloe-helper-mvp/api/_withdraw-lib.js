/*
 * AI 탈퇴 화면 찾기 — 서버 함수에서 쓰는 도우미 (테스트 가능하게 분리)
 * 파일 이름이 _로 시작해서 Vercel이 이 파일 자체를 API 주소로 만들지 않아요.
 */
"use strict";

/** 주소가 그 사이트 도메인(또는 하위 도메인) 안에 있는지. 가짜 사이트로 보내는 걸 막아요. */
function isOnSiteDomain(url, domains) {
  try {
    var u = new URL(url);
    if (u.protocol !== "https:") return false;
    var host = u.hostname.toLowerCase();
    return (domains || []).some(function (d) {
      d = String(d).toLowerCase();
      return host === d || host.endsWith("." + d);
    });
  } catch (e) {
    return false;
  }
}

/** AI 답에서 JSON 하나를 꺼내요. 못 꺼내면 null */
function parseAiJson(text) {
  if (!text) return null;
  var m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch (e) {
    return null;
  }
}

/** AI 답을 화면에 넘길 모양으로 정리해요. 도메인 밖 주소는 버려요. */
function normalizeResult(raw, domains) {
  raw = raw || {};
  var url = typeof raw.withdrawUrl === "string" && isOnSiteDomain(raw.withdrawUrl, domains) ? raw.withdrawUrl : null;
  var steps = Array.isArray(raw.steps)
    ? raw.steps.filter(function (s) { return typeof s === "string" && s.trim(); }).slice(0, 8).map(function (s) { return s.trim().slice(0, 80); })
    : [];
  var sources = Array.isArray(raw.sources)
    ? raw.sources.filter(function (s) { return typeof s === "string" && /^https:\/\//.test(s); }).slice(0, 3)
    : [];
  var note = typeof raw.note === "string" ? raw.note.trim().slice(0, 200) : "";
  return { withdrawUrl: url, steps: steps, note: note, sources: sources };
}

function buildPrompt(site) {
  return [
    "다음 사이트의 회원탈퇴 화면을 찾아 주세요.",
    "사이트 이름: " + site.name,
    "도메인: " + site.domains.join(", "),
    site.homeUrl ? "공식 주소: " + site.homeUrl : "",
    "",
    "방법",
    "- 웹 검색으로 그 사이트의 공식 고객센터, FAQ, 도움말을 먼저 찾아요. 블로그는 오래돼서 틀릴 수 있으니, 공식 안내와 다르면 공식 안내를 따라요.",
    "- withdrawUrl은 로그인한 사용자가 열면 회원탈퇴 신청 화면이 나오는 주소예요. 반드시 이 사이트 도메인 안의 https 주소여야 해요.",
    "- 확실하지 않으면 withdrawUrl은 null로 두고, 메뉴 순서(steps)만 적어요. 주소를 지어내지 마세요.",
    "",
    "JSON 하나만 답해요. 다른 글은 쓰지 마세요.",
    '{"withdrawUrl": "https://... 또는 null", "steps": ["마이페이지", "회원정보 수정", "회원탈퇴"], "note": "탈퇴 전에 알아둘 것 한 문장 또는 빈 문자열", "sources": ["참고한 공식 안내 주소"]}'
  ].filter(Boolean).join("\n");
}

module.exports = { isOnSiteDomain: isOnSiteDomain, parseAiJson: parseAiJson, normalizeResult: normalizeResult, buildPrompt: buildPrompt };

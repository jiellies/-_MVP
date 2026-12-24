/*
 * POST /api/track  — 사용 기록을 구글 시트로 넘겨요 (Vercel 서버 함수)
 *
 * 보내는 값: src/shared/track.js 의 buildEvent 한 줄
 * 준비: Vercel 환경 변수 TRACK_WEBHOOK_URL 에 구글 시트 Apps Script 웹 앱 주소를 넣어요 (docs/track-setup.md).
 *       주소가 없으면 기록은 Vercel 로그에만 남고, 화면은 그대로 동작해요.
 * 이메일·이름·메일 내용은 받지도 넘기지도 않아요. 아래 FIELDS에 있는 값만 넘겨요.
 */
"use strict";

var FIELDS = ["event", "at", "anonId", "page", "sample", "domain", "kind", "via", "result", "url"];
var EVENTS = ["visit", "mail_connected", "withdraw_click", "withdraw_done", "route_feedback", "withdraw_undo"];

function clean(body) {
  if (!body || EVENTS.indexOf(body.event) === -1) return null;
  var row = {};
  FIELDS.forEach(function (k) {
    var v = body[k];
    row[k] = typeof v === "boolean" ? v : typeof v === "string" ? v.slice(0, k === "url" ? 300 : 100) : "";
  });
  return row;
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  var chunks = [];
  for await (var c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    return res.end();
  }
  var row;
  try {
    row = clean(await readBody(req));
  } catch (e) {
    row = null;
  }
  if (!row) {
    res.statusCode = 400;
    return res.end();
  }

  console.log("[track]", JSON.stringify(row));

  var url = process.env.TRACK_WEBHOOK_URL;
  if (url) {
    try {
      await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(row) });
    } catch (e) {
      console.log("[track] 시트 기록 실패", e.message);
    }
  }
  res.statusCode = 204;
  res.end();
};

module.exports.clean = clean;

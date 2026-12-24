/*
 * 사용 기록을 받는 구글 시트 스크립트 (docs/track-setup.md 참고)
 *
 * 구글 시트 → 확장 프로그램 → Apps Script 에 이 내용을 통째로 붙여넣고,
 * 배포 → 새 배포 → 웹 앱 (실행: 나, 액세스: 모든 사용자) 으로 배포해요.
 * 배포 주소를 Vercel 환경 변수 TRACK_WEBHOOK_URL 에 넣어요.
 */
var COLUMNS = ["event", "at", "anonId", "page", "sample", "domain", "kind", "via", "result", "url"];

function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("events")
    || SpreadsheetApp.getActiveSpreadsheet().insertSheet("events");
  if (sheet.getLastRow() === 0) sheet.appendRow(COLUMNS);
  var data = JSON.parse(e.postData.contents || "{}");
  sheet.appendRow(COLUMNS.map(function (k) { return data[k] === undefined ? "" : data[k]; }));
  return ContentService.createTextOutput("ok");
}

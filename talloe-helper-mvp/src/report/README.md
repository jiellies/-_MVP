# 주간 레포트 (src/report)

메일을 많이 보낸 사이트 순서로 보여 주고, 사이트마다 위험도를 3단계로 나누는 화면이에요.
지금은 샘플 데이터로 동작하고, 로그인 파트가 Gmail 데이터를 넘겨 주면 그대로 쓸 수 있게 만들었어요.

## 열어 보기

`index.html`을 브라우저로 열면 돼요. 서버 없이 더블클릭으로도 열려요.

## 화면에 보이는 것

1. 숫자 3칸: 받은 메일, 보낸 사이트, 안 쓰는 곳 메일
2. 위험도 3단계 칩: 탈퇴 위험 높음, 탈퇴 권장, 안전함과 각 사이트 수. 칩을 누르면 그 단계만 목록에 남아요
3. 메일 많이 온 순 목록: 순위, 사이트 이름, 메일 수, 위험 이유 한 줄, 위험도 배지, [탈퇴]
4. 이미 탈퇴한 사이트는 배지 대신 "탈퇴 완료"
5. 사이트마다 [탈퇴 필요 없음] 글자 버튼: 자주 쓰는 사이트를 누르면 목록과 위험도 칩 숫자에서 빠지고, 순위는 남은 사이트끼리 다시 매겨요
6. 맨 아래 "탈퇴 필요 없는 사이트 N" 칸 (접혀 있음): 남겨 둔 사이트와 [다시 목록에]. 유출 이력이 있는 곳은 "비밀번호를 다른 곳과 다르게 써 주세요" 한 줄을 보여 줘요

## 파일

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 틀 |
| `report.js` | 메일 목록으로 WeeklyReport 만들기, 위험도 3단계로 나누기, 남겨 둔 사이트 빼기(`splitKept`) |
| `risk.js` | `computeRisk()` 위험도 점수 계산 (docs/schema.md 4번 표 그대로) |
| `render.js` | 화면 그리기, 버튼 동작 |
| `report.css` | 스타일. 앞부분은 design-system.md를 옮긴 임시 공통 스타일 |
| `sample-data.js` | 샘플 사이트 9곳과 샘플 메일 (Gmail 연결 전까지만) |

테스트: 저장소 맨 위에서 `node --test talloe-helper-mvp/tests/report.test.js`

## 다른 파트와 연결하는 법

**로그인 파트 (Gmail 데이터 넘기기)**

```js
ReportScreen.show(input, sites);
```

`input` 모양 (메일 본문은 필요 없어요)

```js
{
  weekStart: "2026-12-07",              // 이번 주 월요일
  messages: [                           // 이번 주와 지난주, 2주치
    { from: "쿠팡 <news@email.coupang.com>", date: "2026-12-08T09:12:00+09:00",
      labels: ["CATEGORY_PROMOTIONS"] }
  ],
  lastActivity: { "coupang.com": "2026-11-30" }  // 선택: 1년 안에 광고 아닌 메일이 마지막으로 온 날
}
```

`sites`는 `sites.json` 배열이에요. 광고 여부는 Gmail 프로모션 라벨(`CATEGORY_PROMOTIONS`)로 판단해요.

**탈퇴 파트 ([탈퇴] 버튼)**

```js
window.ReportHooks = {
  onWithdraw: function (siteStat, site) { /* 4번 탈퇴 화면 찾기 시작 */ }
};
```

정해 두지 않으면 "탈퇴 파트와 연결하면 열려요" 안내만 떠요.
탈퇴 기록은 `localStorage`의 `withdrawRecords`(schema.md 5번)를 읽어서 "탈퇴 완료"로 보여 줘요.

**탈퇴 필요 없음 기록**

남겨 둔 사이트는 `localStorage`의 `keepSites`(schema.md 6번)에 저장해요. 이 화면만 읽고 써요.
이미 탈퇴한 사이트는 남겨 둔 기록이 있어도 "탈퇴 완료"로 목록에 그대로 보여요.

## 나중에 바꿀 것

- `src/shared/sites.json`이 생기면 `SampleData.SAMPLE_SITES` 대신 그걸 써요
- `src/shared/theme.css`가 생기면 `index.html`에서 먼저 불러오고, `report.css`의 임시 공통 부분은 지워요
- 샘플 사이트의 유출 이력은 공개 보도를 바탕으로 적었어요. `sites.json`을 채울 때 다시 확인해 주세요
- 단계 이름을 "탈퇴 위험 높음, 탈퇴 권장, 안전함"으로 바꿨어요. docs/design-system.md 표(탈퇴 권장, 정리 권장, 위험 낮음)도 같이 고쳐야 해요

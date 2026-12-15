# 八字排盤（BaziChart）

輸入出生日期、時間與性別，排出四柱八字的靜態網站。排盤邏輯集中在一個沒有外部相依的 ES module，可以單獨拿去別的專案用。

## 功能

- 四柱：年柱以立春、月柱以十二節的精確時刻為界；日柱、時柱用五鼠遁
- 十神（主星、副星）、藏干、納音、十二長生（星運、自坐）、空亡、胎元
- 常見神煞：天乙、太極、文昌、祿神、羊刃、紅豔、金輿、國印、學堂、桃花、驛馬、華蓋、將星、劫煞、災煞、亡神、紅鸞、天喜、孤辰、寡宿、龍德、天德、月德、月破、天羅地網、魁罡
- 五行個數與月令旺相休囚死
- 大運（順逆、起運時間）、流年、流月
- 天干五合與相沖、地支六合、六沖、三合、半合、三會、刑、害，以及天剋地沖、天合地合
- 選項：時區、23 點後日柱算隔日或當日、真太陽時（經度加均時差）

可排範圍：1901–2099 年。

## 目錄

| 路徑 | 內容 |
| --- | --- |
| `docs/` | 網站本體，純靜態，可直接放到 GitHub Pages |
| `docs/js/bazi.js` | 排盤引擎（純函式，無 DOM） |
| `docs/js/terms-data.js` | 1900–2100 年二十四節氣時刻表（自動產生） |
| `docs/js/app.js` | 畫面 |
| `tools/gen-terms.mjs` | 用 astronomy-engine 重新產生節氣表 |
| `test/` | 固定案例測試、與 lunar-javascript 的隨機交叉比對 |

## 開發

```bash
npm install
npm test            # 固定案例
npm run crosscheck  # 與 lunar-javascript 隨機比對 20000 筆
npm run serve       # http://localhost:8080
```

## 引擎用法

```js
import { buildChart, gzName } from './docs/js/bazi.js';

const chart = buildChart({ year: 2000, month: 1, day: 1, hour: 12, minute: 0, gender: 'male', tz: 8 });
chart.pillars.map((p) => p.name);            // ['己卯', '丙子', '戊午', '戊午']（年、月、日、時）
chart.luck.cycles.map((c) => gzName(c.gz));  // 大運
```

## 排盤規則

- 起運：出生到下一個節（順行）或上一個節（逆行）的時間，三天折一年、一天折四個月、一個時辰折十天，以分鐘精算。陽年男、陰年女順行，其餘逆行。
- 歲數一律用虛歲（出生當年為 1 歲）。
- 十二長生採陽順陰逆。
- 不處理日光節約時間，出生時若有實施請先減一小時。
- 尚未包含農曆日期、命宮、身宮、小運。

## 部署到 GitHub Pages

Settings → Pages → Source 選 `Deploy from a branch`，Branch 選 `main`、資料夾選 `/docs`。私有 repo 需要付費方案才能開 Pages。

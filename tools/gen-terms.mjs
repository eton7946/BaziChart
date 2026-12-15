// 以 astronomy-engine 計算 1900–2100 年二十四節氣的精確時刻（UTC 秒），輸出為精簡資料檔。
// 用法：node tools/gen-terms.mjs
import * as A from 'astronomy-engine';
import { writeFileSync } from 'node:fs';
const Y0 = 1900, Y1 = 2100;
const out = [];
for (let y = Y0; y <= Y1; y++) {
  for (let k = 0; k < 24; k++) {
    const lon = (285 + 15 * k) % 360;
    // 每個節氣大約落在該年的第 5 + 15.22k 天，前後各留幾天搜尋
    const guess = new Date(Date.UTC(y, 0, 1) + (k * 15.2184 - 1) * 86400000);
    const t = A.SearchSunLongitude(lon, guess, 12);
    if (!t) throw new Error(`no term ${y} ${k}`);
    out.push(Math.round(t.date.getTime() / 1000));
  }
}
const base = out[0];
const deltas = out.slice(1).map((v, i) => (v - out[i]).toString(36));
const src = `// 自動產生，請勿手動修改（node tools/gen-terms.mjs）
// 1900–2100 年二十四節氣時刻：每年 24 個，自小寒起算；以 UTC 秒儲存（首筆為絕對值，其餘為 36 進位差值）。
export const TERM_START_YEAR = ${Y0};
export const TERM_END_YEAR = ${Y1};
export const TERM_BASE = ${base};
export const TERM_DELTAS = "${deltas.join(',')}";
`;
writeFileSync(new URL('../docs/js/terms-data.js', import.meta.url), src);
console.log('terms', out.length, 'bytes', src.length);
const show = (y,k)=>new Date(out[(y-Y0)*24+k]*1000+8*3600e3).toISOString();
console.log('1988 寒露 (UTC+8):', show(1988,18), ' 2024 立春:', show(2024,2));

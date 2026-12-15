// 與 lunar-javascript 交叉比對四柱與起運（隨機抽樣）。用法：node test/crosscheck.mjs [筆數]
import { createRequire } from 'node:module';
import { fourPillars, luckCycles, gzName } from '../docs/js/bazi.js';
const { Solar } = createRequire(import.meta.url)('lunar-javascript');
const N = Number(process.argv[2] || 20000);
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let bad = 0, nearTerm = 0, luckBad = 0;
for (let i = 0; i < N; i++) {
  const y = 1901 + Math.floor(rnd() * 198), m = 1 + Math.floor(rnd() * 12), d = 1 + Math.floor(rnd() * 28);
  const h = Math.floor(rnd() * 24), mi = Math.floor(rnd() * 60);
  for (const ziMode of ['next', 'same']) {
    const fp = fourPillars({ year: y, month: m, day: d, hour: h, minute: mi, tz: 8, ziMode });
    const mine = fp.pillars.map(gzName).join(' ');
    const ec = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();
    ec.setSect(ziMode === 'next' ? 1 : 2);
    const ref = [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()].join(' ');
    if (mine !== ref) {
      // 距節氣交接 2 分鐘內的差異視為兩套天文演算法的秒級誤差
      const near = Math.min(Math.abs(fp.utc - fp.prevJie.utc), Math.abs(fp.nextJie.utc - fp.utc)) < 120000;
      if (near) nearTerm++; else { bad++; if (bad < 10) console.log('MISMATCH', y, m, d, h, mi, ziMode, '|', mine, '|', ref); }
    }
    if (ziMode === 'next') for (const g of ['male', 'female']) {
      const yun = ec.getYun(g === 'male' ? 1 : 0, 2); // sect 2：以分鐘精算
      const lc = luckCycles(fp, g);
      const a = `${lc.offset.years}/${lc.offset.months}/${lc.offset.days}`, b = `${yun.getStartYear()}/${yun.getStartMonth()}/${yun.getStartDay()}`;
      const dy = yun.getDaYun()[1];
      if (gzName(lc.cycles[0].gz) !== dy.getGanZhi()) { luckBad++; if (luckBad < 10) console.log('LUCK GZ', y, m, d, h, mi, g, gzName(lc.cycles[0].gz), dy.getGanZhi()); }
      else if (a !== b && process.env.VERBOSE && luckBad++ < 10) console.log('LUCK START', y, m, d, h, mi, g, a, b);
    }
  }
}
console.log(`抽樣 ${N} 筆 ×2 種子時設定：四柱不符 ${bad}，節氣交接 2 分鐘內的差異 ${nearTerm}，大運干支不符 ${luckBad}`);
process.exit(bad || luckBad ? 1 : 0);

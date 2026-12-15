// 八字排盤核心（純邏輯、無 DOM、無外部相依）
// 所有干支以索引表示：天干 0–9（甲…癸）、地支 0–11（子…亥）、六十甲子 0–59（甲子…癸亥）。
import { TERM_START_YEAR, TERM_END_YEAR, TERM_BASE, TERM_DELTAS } from './terms-data.js';

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const WUXING = ['木', '火', '土', '金', '水'];
export const TERM_NAMES = [
  '小寒', '大寒', '立春', '雨水', '驚蟄', '春分', '清明', '穀雨', '立夏', '小滿', '芒種', '夏至',
  '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
];
export const SHISHEN = ['比肩', '劫財', '食神', '傷官', '偏財', '正財', '七殺', '正官', '偏印', '正印'];
export const SHISHEN_SHORT = ['比', '劫', '食', '傷', '才', '財', '殺', '官', '梟', '印'];
export const CHANGSHENG = ['長生', '沐浴', '冠帶', '臨官', '帝旺', '衰', '病', '死', '墓', '絕', '胎', '養'];
export const PILLAR_NAMES = ['年柱', '月柱', '日柱', '時柱'];

const NAYIN = [
  '海中金', '爐中火', '大林木', '路旁土', '劍鋒金', '山頭火', '澗下水', '城頭土', '白蠟金', '楊柳木',
  '泉中水', '屋上土', '霹靂火', '松柏木', '長流水', '砂中金', '山下火', '平地木', '壁上土', '金箔金',
  '覆燈火', '天河水', '大驛土', '釵釧金', '桑柘木', '大溪水', '砂中土', '天上火', '石榴木', '大海水',
];
// 地支藏干：本氣、中氣、餘氣
const HIDDEN = [[9], [5, 9, 7], [0, 2, 4], [1], [4, 1, 9], [2, 6, 4], [3, 5], [5, 3, 1], [6, 8, 4], [7], [4, 7, 3], [8, 0]];
const ZHI_WUXING = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
// 十天干「長生」所在地支（陽順陰逆）
const CS_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

const mod = (n, m) => ((n % m) + m) % m;
const DAY = 86400000;

// ───────── 基本對照 ─────────
export const ganWuxing = (g) => g >> 1;
export const zhiWuxing = (z) => ZHI_WUXING[z];
export const isYang = (i) => i % 2 === 0;
export const gzIndex = (g, z) => { for (let i = g; i < 60; i += 10) if (i % 12 === z) return i; return -1; };
export const gzName = (i) => GAN[i % 10] + ZHI[i % 12];
export const nayin = (i) => NAYIN[i >> 1];
export const hiddenStems = (z) => HIDDEN[z];

/** 十神：以日干 dayGan 看另一天干 g */
export function shishen(dayGan, g) {
  const rel = mod(ganWuxing(g) - ganWuxing(dayGan), 5); // 0同 1我生 2我剋 3剋我 4生我
  return rel * 2 + (isYang(dayGan) === isYang(g) ? 0 : 1);
}
/** 十二長生：天干 g 在地支 z 的狀態 */
export function changsheng(g, z) {
  return isYang(g) ? mod(z - CS_START[g], 12) : mod(CS_START[g] - z, 12);
}
/** 旬空（空亡）的兩個地支 */
export function kongwang(gz) {
  const head = mod(gz - (gz % 10), 12);
  return [mod(head + 10, 12), mod(head + 11, 12)];
}

// ───────── 節氣 ─────────
let TERMS = null;
function terms() {
  if (!TERMS) {
    TERMS = [TERM_BASE];
    for (const d of TERM_DELTAS.split(',')) TERMS.push(TERMS[TERMS.length - 1] + parseInt(d, 36));
  }
  return TERMS;
}
/** 某年第 k 個節氣（0 小寒 … 23 冬至）的 UTC 毫秒 */
export function termTime(year, k) {
  if (year < TERM_START_YEAR || year > TERM_END_YEAR) throw new RangeError(`僅支援 ${TERM_START_YEAR}–${TERM_END_YEAR} 年`);
  return terms()[(year - TERM_START_YEAR) * 24 + k] * 1000;
}
/** 找出 utc 之前（含）最近的「節」（十二節，非中氣），回傳在整張表中的位置 */
function jieAtOrBefore(utc) {
  const t = terms(), s = utc / 1000;
  let lo = 0, hi = t.length / 2 - 1; // 第 j 個節 = t[2j]
  if (s < t[0] || s >= t[t.length - 2]) throw new RangeError('日期超出可排盤範圍');
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid * 2] <= s) lo = mid; else hi = mid - 1; }
  return lo;
}
const jieInfo = (j) => ({ index: j, year: TERM_START_YEAR + Math.floor(j / 12), term: (j % 12) * 2, name: TERM_NAMES[(j % 12) * 2], utc: terms()[j * 2] * 1000 });

// ───────── 真太陽時 ─────────
/** 均時差（分鐘），utc 為毫秒。精度約數秒，足供排盤。 */
export function equationOfTime(utc) {
  const d = utc / DAY - 10957.5; // 距 J2000 的日數
  const rad = Math.PI / 180;
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad;
  let diff = mod(q - ra + 180, 360) - 180;
  return diff * 4;
}

// ───────── 四柱 ─────────
/**
 * 排四柱。
 * @param {object} o
 * @param {number} o.year o.month o.day o.hour o.minute  出生地當地的鐘錶時間
 * @param {number} [o.tz=8]            時區（小時，東正西負）
 * @param {number|null} [o.longitude]  出生地經度；有給且 trueSolar 為真時以真太陽時定日柱、時柱
 * @param {boolean} [o.trueSolar=false]
 * @param {'next'|'same'} [o.ziMode='next']  23:00 後日柱：next 算隔日（子初換日）、same 仍算當日（晚子時）
 */
export function fourPillars(o) {
  const tz = o.tz ?? 8;
  const clock = Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute || 0);
  if (o.year < 100) throw new RangeError('年份不正確');
  const utc = clock - tz * 3600000;

  // 定日、時用的當地時間（可選真太陽時）
  let local = clock, solarOffsetMin = 0;
  if (o.trueSolar && o.longitude != null && !Number.isNaN(o.longitude)) {
    solarOffsetMin = (o.longitude - tz * 15) * 4 + equationOfTime(utc);
    local = clock + Math.round(solarOffsetMin * 60000);
  }
  const L = new Date(local);
  const hour = L.getUTCHours();

  // 年柱：以立春為界
  const cy = new Date(clock).getUTCFullYear();
  const baziYear = utc >= termTime(cy, 2) ? cy : cy - 1;
  const yearGz = mod(baziYear - 4, 60);

  // 月柱：以十二節為界，五虎遁
  const j = jieAtOrBefore(utc);
  const monthZhi = mod(1 + (j % 12), 12);
  const monthGan = mod((yearGz % 10 % 5) * 2 + 2 + mod(monthZhi - 2, 12), 10);
  const monthGz = gzIndex(monthGan, monthZhi);

  // 日柱：1970-01-01 為辛巳日（索引 17）
  const dayNum = Math.floor(local / DAY);
  const late = hour >= 23;
  const dayGz = mod(dayNum + 17 + (late && (o.ziMode ?? 'next') === 'next' ? 1 : 0), 60);

  // 時柱：五鼠遁；23 點後的子時一律用隔日日干起時
  const hourZhi = Math.floor((hour + 1) / 2) % 12;
  const baseDayGan = mod(dayNum + 17 + (late ? 1 : 0), 10);
  const hourGan = mod((baseDayGan % 5) * 2 + hourZhi, 10);
  const hourGz = gzIndex(hourGan, hourZhi);

  return {
    pillars: [yearGz, monthGz, dayGz, hourGz], // 年、月、日、時
    baziYear, utc, clock, local, tz, solarOffsetMin,
    prevJie: jieInfo(j), nextJie: jieInfo(j + 1),
  };
}

// ───────── 大運 ─────────
function addYMD(ms, y, m, d) {
  const t = new Date(ms);
  const r = new Date(Date.UTC(t.getUTCFullYear() + y, t.getUTCMonth() + m, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()));
  return r.getTime() + d * DAY;
}
/**
 * 起運與大運。三天折一年、一天折四個月、一個時辰折十天（以分鐘精算）。
 * @param {object} fp  fourPillars 的結果
 * @param {'male'|'female'} gender
 * @param {number} [count=10]
 */
export function luckCycles(fp, gender, count = 10) {
  const [yearGz, monthGz, dayGz] = fp.pillars;
  const forward = isYang(yearGz % 10) === (gender === 'male');
  const target = forward ? fp.nextJie : fp.prevJie;
  const minutes = Math.abs(target.utc - fp.utc) / 60000;
  const years = Math.floor(minutes / 4320);
  const months = Math.floor((minutes % 4320) / 360);
  const days = Math.floor((minutes % 360) / 12);
  const start = addYMD(fp.clock, years, months, days); // 以出生地鐘錶時間表示
  const birthYear = new Date(fp.clock).getUTCFullYear();
  const startYear = new Date(start).getUTCFullYear();
  const dayGan = dayGz % 10;
  const cycles = [];
  for (let i = 0; i < count; i++) {
    const gz = mod(monthGz + (forward ? i + 1 : -(i + 1)), 60);
    const y = startYear + i * 10;
    cycles.push({
      gz, startYear: y, endYear: y + 9, age: y - birthYear + 1, // 虛歲
      start: addYMD(start, i * 10, 0, 0),
      shishen: shishen(dayGan, gz % 10),
      hidden: HIDDEN[gz % 12].map((g) => ({ gan: g, shishen: shishen(dayGan, g) })),
      changsheng: changsheng(dayGan, gz % 12),
    });
  }
  return { forward, target, offset: { years, months, days }, start, startYear, startAge: startYear - birthYear + 1, cycles };
}

/** 流年：某西元年（以立春為界的干支年） */
export function annualPillar(year, dayGan, birthYear) {
  const gz = mod(year - 4, 60);
  return {
    year, gz, age: birthYear != null ? year - birthYear + 1 : null,
    shishen: shishen(dayGan, gz % 10),
    hidden: HIDDEN[gz % 12].map((g) => ({ gan: g, shishen: shishen(dayGan, g) })),
    changsheng: changsheng(dayGan, gz % 12),
  };
}
/** 流月：某干支年的十二個月（寅月起），附各月起始節氣時刻 */
export function monthlyPillars(year, dayGan) {
  const yearGan = mod(year - 4, 10);
  const list = [];
  for (let i = 0; i < 12; i++) {
    const zhi = mod(2 + i, 12);
    const gz = gzIndex(mod((yearGan % 5) * 2 + 2 + i, 10), zhi);
    const k = 2 + i * 2; // 立春=2 … 大雪=22，小寒屬次年
    const utc = k < 24 ? termTime(year, k) : termTime(year + 1, 0);
    list.push({ gz, term: TERM_NAMES[k % 24], utc, shishen: shishen(dayGan, gz % 10), zhiShishen: shishen(dayGan, HIDDEN[zhi][0]) });
  }
  return list;
}

// ───────── 五行 ─────────
/** 以月令判定五行旺相休囚死，回傳依五行索引排列的狀態 */
export function wuxingState(monthZhi) {
  const m = ZHI_WUXING[monthZhi], r = [];
  r[m] = '旺'; r[mod(m + 1, 5)] = '相'; r[mod(m + 4, 5)] = '休'; r[mod(m + 3, 5)] = '囚'; r[mod(m + 2, 5)] = '死';
  return r;
}
/** 五行個數：surface 為八個字本身，withHidden 另計入全部藏干 */
export function wuxingCount(pillars) {
  const surface = [0, 0, 0, 0, 0], hidden = [0, 0, 0, 0, 0];
  for (const p of pillars) {
    surface[ganWuxing(p % 10)]++; surface[ZHI_WUXING[p % 12]]++;
    hidden[ganWuxing(p % 10)]++;
    for (const g of HIDDEN[p % 12]) hidden[ganWuxing(g)]++;
  }
  return { surface, withHidden: hidden };
}

// ───────── 合沖刑害 ─────────
const GAN_HE = { '0,5': '土', '1,6': '金', '2,7': '水', '3,8': '木', '4,9': '火' };
const ZHI_HE = { '0,1': '土', '2,11': '木', '3,10': '火', '4,9': '金', '5,8': '水', '6,7': '土' };
const ZHI_HAI = ['0,7', '1,6', '2,5', '3,4', '8,11', '9,10'];
const SANHE = [[8, 0, 4, '水'], [11, 3, 7, '木'], [2, 6, 10, '火'], [5, 9, 1, '金']];
const SANHUI = [[2, 3, 4, '木'], [5, 6, 7, '火'], [8, 9, 10, '金'], [11, 0, 1, '水']];
const XING = { '2,5': '寅巳相刑', '5,8': '巳申相刑', '2,8': '寅申相刑', '1,10': '丑戌相刑', '7,10': '戌未相刑', '1,7': '丑未相刑', '0,3': '子卯相刑' };
const SELF_XING = [4, 6, 9, 11];
const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);

/**
 * 找出各柱之間的合、沖、刑、害。items 為 [{label, gz}]，可包含大運、流年。
 * 回傳 { gan: [], zhi: [], pillar: [] } 三組文字提示。
 */
export function relations(items) {
  const gan = [], zhi = [], pillar = [];
  const n = items.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const A = items[a], B = items[b];
    const ga = A.gz % 10, gb = B.gz % 10, za = A.gz % 12, zb = B.gz % 12;
    const tag = `${A.label}${B.label}`;
    const he = GAN_HE[key(ga, gb)];
    const chong = Math.abs(ga - gb) === 6; // 甲庚、乙辛、丙壬、丁癸
    // 天干相剋（同陰陽、五行相剋）
    const ke = isYang(ga) === isYang(gb) && [2, 3].includes(mod(ganWuxing(ga) - ganWuxing(gb), 5));
    if (he) gan.push(`${tag}：${GAN[ga]}${GAN[gb]}合化${he}`);
    if (chong) gan.push(`${tag}：${GAN[ga]}${GAN[gb]}相沖`);
    const zhe = ZHI_HE[key(za, zb)], zchong = mod(za - zb, 12) === 6;
    if (zhe) zhi.push(`${tag}：${ZHI[za]}${ZHI[zb]}六合${za === 6 || zb === 6 ? '' : '化' + zhe}`);
    if (zchong) zhi.push(`${tag}：${ZHI[za]}${ZHI[zb]}相沖`);
    if (ZHI_HAI.includes(key(za, zb))) zhi.push(`${tag}：${ZHI[za]}${ZHI[zb]}相害`);
    if (XING[key(za, zb)]) zhi.push(`${tag}：${XING[key(za, zb)]}`);
    if (za === zb && SELF_XING.includes(za)) zhi.push(`${tag}：${ZHI[za]}${ZHI[zb]}自刑`);
    for (const [x, y, z, e] of SANHE) {
      if (za !== zb && [x, y, z].includes(za) && [x, y, z].includes(zb) && (za === y || zb === y)) zhi.push(`${tag}：${ZHI[za]}${ZHI[zb]}半合${e}局`);
    }
    if ((ke || chong) && zchong) pillar.push(`${tag}：天剋地沖`);
    if (he && zhe) pillar.push(`${tag}：天合地合`);
    if (A.gz === B.gz) pillar.push(`${tag}：伏吟（干支相同）`);
  }
  const present = new Set(items.map((i) => i.gz % 12));
  for (const [x, y, z, e] of SANHE) if ([x, y, z].every((v) => present.has(v))) zhi.push(`${ZHI[x]}${ZHI[y]}${ZHI[z]}三合${e}局`);
  for (const [x, y, z, e] of SANHUI) if ([x, y, z].every((v) => present.has(v))) zhi.push(`${ZHI[x]}${ZHI[y]}${ZHI[z]}三會${e}方`);
  if ([2, 5, 8].every((v) => present.has(v))) zhi.push('寅巳申三刑');
  if ([1, 10, 7].every((v) => present.has(v))) zhi.push('丑戌未三刑');
  return { gan, zhi, pillar };
}

// ───────── 神煞 ─────────
const byGan = (s) => [...s].map((c) => ZHI.indexOf(c)); // 以天干順序列出對應地支
const TIANYI = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [6, 2], [5, 3], [5, 3]];
const TAIJI = [[0, 6], [0, 6], [3, 9], [3, 9], [4, 10, 1, 7], [4, 10, 1, 7], [2, 11], [2, 11], [5, 8], [5, 8]];
const WENCHANG = byGan('巳午申酉申酉亥子寅卯');
const LU = byGan('寅卯巳午巳午申酉亥子');
const YANGREN = byGan('卯寅午巳午巳酉申子亥');
const HONGYAN = byGan('午申寅未辰辰戌酉子申');
const JINYU = byGan('辰巳未申未申戌亥丑寅');
const GUOYIN = byGan('戌亥丑寅丑寅辰巳未申');
// 以三合局查：申子辰、寅午戌、巳酉丑、亥卯未
const SANHE_SHA = {
  // 局：    申子辰  寅午戌  巳酉丑  亥卯未
  桃花: byGan('酉卯午子'), 驛馬: byGan('寅申亥巳'), 華蓋: byGan('辰戌丑未'), 將星: byGan('子午酉卯'),
  劫煞: byGan('巳亥寅申'), 災煞: byGan('午子卯酉'), 亡神: byGan('亥巳申寅'),
};
const juOf = (z) => ({ 8: 0, 0: 0, 4: 0, 2: 1, 6: 1, 10: 1, 5: 2, 9: 2, 1: 2, 11: 3, 3: 3, 7: 3 }[z]);
const TIANDE = ['巳', '庚', '丁', '申', '壬', '辛', '亥', '甲', '癸', '寅', '丙', '乙']; // 依月支 子…亥
const YUEDE = [8, 6, 2, 0, 8, 6, 2, 0, 8, 6, 2, 0]; // 依月支 子…亥 對應天干
const KUIGANG = [gzIndex(6, 4), gzIndex(8, 4), gzIndex(4, 10), gzIndex(6, 10)];

/**
 * 常見神煞。回傳長度 4 的陣列（年、月、日、時），每項為該柱的神煞名稱清單。
 * 查法：天乙、太極、文昌以日干與年干查；祿、羊刃、紅豔、金輿、國印、學堂以日干查；
 * 桃花、驛馬、華蓋、將星、劫煞、災煞、亡神以年支與日支查；紅鸞、天喜、孤辰、寡宿、龍德以年支查；
 * 天德、月德、月破以月支查。
 */
export function shensha(pillars) {
  const [yg, mg, dg] = pillars.map((p) => p % 10);
  const [yz, mz, dz] = pillars.map((p) => p % 12);
  void mg;
  const out = [[], [], [], []];
  const add = (i, name) => { if (!out[i].includes(name)) out[i].push(name); };
  pillars.forEach((p, i) => {
    const g = p % 10, z = p % 12;
    for (const base of [dg, yg]) {
      if (TIANYI[base].includes(z)) add(i, '天乙貴人');
      if (TAIJI[base].includes(z)) add(i, '太極貴人');
      if (WENCHANG[base] === z) add(i, '文昌');
    }
    if (LU[dg] === z) add(i, '祿神');
    if (YANGREN[dg] === z) add(i, '羊刃');
    if (HONGYAN[dg] === z) add(i, '紅豔');
    if (JINYU[dg] === z) add(i, '金輿');
    if (GUOYIN[dg] === z) add(i, '國印');
    if (changsheng(dg, z) === 0) add(i, '學堂');
    // 以年支（不查年柱自身）與日支（不查日柱自身）
    for (const [baseIdx, base] of [[0, yz], [2, dz]]) {
      if (baseIdx === i) continue;
      for (const [name, table] of Object.entries(SANHE_SHA)) if (table[juOf(base)] === z) add(i, name);
      if ((base === 10 && z === 11) || (base === 11 && z === 10)) add(i, '天羅');
      if ((base === 4 && z === 5) || (base === 5 && z === 4)) add(i, '地網');
    }
    if (i !== 0) {
      if (z === mod(3 - yz, 12)) add(i, '紅鸞');
      if (z === mod(9 - yz, 12)) add(i, '天喜');
      const season = Math.floor(mod(yz + 1, 12) / 3); // 亥子丑0 寅卯辰1 巳午未2 申酉戌3
      if (z === [2, 5, 8, 11][season]) add(i, '孤辰');
      if (z === [10, 1, 4, 7][season]) add(i, '寡宿');
      if (z === mod(yz + 7, 12)) add(i, '龍德');
    }
    const td = TIANDE[mz];
    if (GAN[g] === td || (i !== 1 && ZHI[z] === td)) add(i, '天德貴人');
    if (g === YUEDE[mz]) add(i, '月德貴人');
    if (i !== 1 && mod(z - mz, 12) === 6) add(i, '月破');
  });
  if (KUIGANG.includes(pillars[2])) add(2, '魁罡');
  return out;
}

// ───────── 整合 ─────────
/** 單柱的完整資訊 */
export function pillarDetail(gz, dayGan, isDayPillar = false) {
  const g = gz % 10, z = gz % 12;
  return {
    gz, gan: g, zhi: z, name: gzName(gz),
    ganWuxing: ganWuxing(g), zhiWuxing: ZHI_WUXING[z],
    shishen: isDayPillar ? null : shishen(dayGan, g),
    hidden: HIDDEN[z].map((h) => ({ gan: h, wuxing: ganWuxing(h), shishen: shishen(dayGan, h) })),
    nayin: nayin(gz),
    xingyun: changsheng(dayGan, z), // 星運：日干臨各支
    zizuo: changsheng(g, z),        // 自坐：各柱天干臨自身地支
    kongwang: kongwang(gz),
  };
}

/**
 * 一次排出完整命盤。參數同 fourPillars，另加 gender。
 */
export function buildChart(o) {
  const fp = fourPillars(o);
  const dayGan = fp.pillars[2] % 10;
  const pillars = fp.pillars.map((gz, i) => pillarDetail(gz, dayGan, i === 2));
  const sha = shensha(fp.pillars);
  pillars.forEach((p, i) => { p.label = PILLAR_NAMES[i]; p.shensha = sha[i]; });
  const luck = luckCycles(fp, o.gender);
  const monthGz = fp.pillars[1];
  return {
    input: { ...o }, gender: o.gender, dayGan,
    pillars, // 年、月、日、時
    baziYear: fp.baziYear, utc: fp.utc, clock: fp.clock, local: fp.local, tz: fp.tz, solarOffsetMin: fp.solarOffsetMin,
    prevJie: fp.prevJie, nextJie: fp.nextJie,
    taiyuan: gzIndex(mod(monthGz % 10 + 1, 10), mod(monthGz % 12 + 3, 12)),
    wuxing: { state: wuxingState(monthGz % 12), count: wuxingCount(fp.pillars) },
    relations: relations(fp.pillars.map((gz, i) => ({ label: '年月日時'[i], gz }))),
    luck,
  };
}

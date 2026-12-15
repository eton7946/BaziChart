// 固定案例測試。用法：npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../docs/js/bazi.js';

const names = (o) => B.fourPillars(o).pillars.map(B.gzName).join(' ');
const at = (year, month, day, hour, minute = 0, extra = {}) => ({ year, month, day, hour, minute, ...extra });

test('四柱：一般日期', () => {
  assert.equal(names(at(2000, 1, 1, 12)), '己卯 丙子 戊午 戊午');
  assert.equal(names(at(1970, 1, 1, 0)), '己酉 丙子 辛巳 戊子');
});
test('年柱、月柱以立春時刻為界（2024 立春 16:27，UTC+8）', () => {
  assert.equal(names(at(2024, 2, 4, 16, 0)), '癸卯 乙丑 戊戌 庚申');
  assert.equal(names(at(2024, 2, 4, 17, 0)), '甲辰 丙寅 戊戌 辛酉');
});
test('節氣時刻隨時區換算', () => {
  // 同一瞬間：台北 2024-02-04 17:00 = 東京 18:00 = UTC 09:00
  assert.equal(names(at(2024, 2, 4, 9, 0, { tz: 0 })).slice(0, 5), '甲辰 丙寅');
  assert.equal(names(at(2024, 2, 4, 8, 0, { tz: 0 })).slice(0, 5), '癸卯 乙丑');
});
test('子時：23 點後換日與晚子時', () => {
  assert.equal(names(at(2000, 1, 1, 23, 30)), '己卯 丙子 己未 甲子');
  assert.equal(names(at(2000, 1, 1, 23, 30, { ziMode: 'same' })), '己卯 丙子 戊午 甲子');
  assert.equal(names(at(2000, 1, 2, 0, 30)), '己卯 丙子 己未 甲子');
});
test('真太陽時會改變時柱', () => {
  // 東經 87.6（烏魯木齊）用 UTC+8：約慢 2 小時 10 分
  const fp = B.fourPillars(at(2000, 6, 1, 12, 30, { trueSolar: true, longitude: 87.6 }));
  assert.equal(B.ZHI[fp.pillars[3] % 12], '巳');
  assert.ok(Math.abs(fp.solarOffsetMin + 127.4) < 1.5);
});
test('十神、長生、空亡、納音', () => {
  assert.equal(B.SHISHEN[B.shishen(5, 9)], '偏財'); // 己見癸
  assert.equal(B.SHISHEN[B.shishen(5, 8)], '正財');
  assert.equal(B.SHISHEN[B.shishen(0, 6)], '七殺'); // 甲見庚
  assert.equal(B.SHISHEN[B.shishen(0, 9)], '正印');
  assert.equal(B.CHANGSHENG[B.changsheng(0, 11)], '長生'); // 甲長生在亥
  assert.equal(B.CHANGSHENG[B.changsheng(5, 11)], '胎');   // 己在亥
  assert.deepEqual(B.kongwang(B.gzIndex(5, 11)).map((z) => B.ZHI[z]), ['辰', '巳']); // 己亥旬空辰巳
  assert.equal(B.nayin(B.gzIndex(0, 0)), '海中金');
  assert.equal(B.nayin(B.gzIndex(9, 11)), '大海水');
});
test('大運順逆與起運', () => {
  const fp = B.fourPillars(at(2000, 1, 1, 12));
  const m = B.luckCycles(fp, 'male'), f = B.luckCycles(fp, 'female');
  assert.equal(m.forward, false); // 己卯年陰干，男逆女順
  assert.equal(f.forward, true);
  assert.equal(B.gzName(m.cycles[0].gz), '乙亥');
  assert.equal(B.gzName(f.cycles[0].gz), '丁丑');
  // 順行到小寒（2000-01-06 09:01）約 4 天 21 小時 → 1 年 7 個月多
  assert.deepEqual([f.offset.years, f.offset.months], [1, 7]);
  assert.equal(f.cycles[1].startYear - f.cycles[0].startYear, 10);
});
test('流月以五虎遁起寅月', () => {
  assert.equal(B.monthlyPillars(2026, 0).map((m) => B.gzName(m.gz)).join(''), '庚寅辛卯壬辰癸巳甲午乙未丙申丁酉戊戌己亥庚子辛丑');
});
test('合沖刑害與五行旺衰', () => {
  const r = B.relations([{ label: '年', gz: B.gzIndex(4, 4) }, { label: '月', gz: B.gzIndex(8, 10) }, { label: '時', gz: B.gzIndex(9, 9) }]);
  assert.deepEqual(r.gan, ['年時：戊癸合化火']);
  assert.deepEqual(r.zhi, ['年月：辰戌相沖', '年時：辰酉六合化金', '月時：戌酉相害']);
  assert.deepEqual(r.pillar, ['年月：天剋地沖', '年時：天合地合']);
  assert.deepEqual(B.wuxingState(10), ['囚', '休', '旺', '相', '死']); // 戌月
});
test('神煞', () => {
  // 戊辰 壬戌 己亥 癸酉
  const s = B.shensha([B.gzIndex(4, 4), B.gzIndex(8, 10), B.gzIndex(5, 11), B.gzIndex(9, 9)]);
  for (const n of ['太極貴人', '紅豔', '月破']) assert.ok(s[0].includes(n), n);
  for (const n of ['太極貴人', '天羅']) assert.ok(s[1].includes(n), n);
  for (const n of ['紅鸞', '龍德']) assert.ok(s[2].includes(n), n);
  for (const n of ['文昌', '學堂', '桃花', '災煞']) assert.ok(s[3].includes(n), n);
});

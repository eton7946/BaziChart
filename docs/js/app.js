// 畫面層：讀表單 → 呼叫 bazi.js → 產生 HTML
import * as B from './bazi.js';

const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ganEl = (g) => `<span class="e${B.ganWuxing(g)}">${B.GAN[g]}</span>`;
const zhiEl = (z) => `<span class="e${B.zhiWuxing(z)}">${B.ZHI[z]}</span>`;
const gzEl = (gz) => ganEl(gz % 10) + zhiEl(gz % 12);
/** 把 UTC 毫秒轉成出生地時區的「月/日 時:分」 */
const fmt = (utc, tz, withYear = false) => {
  const d = new Date(utc + tz * 3600000);
  return `${withYear ? d.getUTCFullYear() + '/' : ''}${d.getUTCMonth() + 1}/${d.getUTCDate()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};

const state = { chart: null, luck: 0, year: 0, example: false };

// ── 表單 ──
const tzSel = $('#f-tz');
for (let h = -12; h <= 14; h++) tzSel.add(new Option(`UTC${h >= 0 ? '+' : '−'}${Math.abs(h)}`, h, h === 8, h === 8));

function readForm() {
  const [year, month, day] = $('#f-date').value.split('-').map(Number);
  const [hour, minute] = $('#f-time').value.split(':').map(Number);
  if (!year || Number.isNaN(hour)) throw new Error('請填寫出生日期與時間。');
  if (year < 1901 || year > 2099) throw new Error('目前可排 1901 到 2099 年出生的命盤。');
  const trueSolar = $('#f-solar').checked;
  const lonRaw = $('#f-lon').value.trim();
  const longitude = lonRaw === '' ? null : Number(lonRaw);
  if (trueSolar && (longitude == null || Number.isNaN(longitude) || Math.abs(longitude) > 180)) {
    throw new Error('使用真太陽時需要填出生地經度（−180 到 180）。');
  }
  return {
    year, month, day, hour, minute,
    gender: $('#f-female').checked ? 'female' : 'male',
    tz: Number(tzSel.value), ziMode: $('#f-zi').value, trueSolar, longitude,
  };
}

function run(input, example = false) {
  const err = $('#err');
  err.hidden = true;
  try {
    const chart = B.buildChart(input);
    const now = new Date().getFullYear();
    let i = chart.luck.cycles.findIndex((c) => now >= c.startYear && now <= c.endYear);
    if (i < 0) i = 0;
    const c = chart.luck.cycles[i];
    Object.assign(state, { chart, luck: i, year: now >= c.startYear && now <= c.endYear ? now : c.startYear, example });
    render();
    // 把目前的大運、流年捲到看得到的位置
    document.querySelectorAll('.strip').forEach((st) => {
      const on = st.querySelector('[aria-pressed="true"]');
      if (on) st.scrollLeft = on.offsetLeft - st.offsetLeft - (st.clientWidth - on.offsetWidth) / 2;
    });
  } catch (e) {
    err.textContent = e instanceof RangeError ? '這個日期超出可排範圍（1901–2099 年）。' : e.message;
    err.hidden = false;
  }
}

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  try { run(readForm()); } catch (er) { const err = $('#err'); err.textContent = er.message; err.hidden = false; }
});

$('#result').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-luck],button[data-year]');
  if (!b) return;
  if (b.dataset.luck != null) {
    state.luck = Number(b.dataset.luck);
    state.year = state.chart.luck.cycles[state.luck].startYear;
  } else state.year = Number(b.dataset.year);
  const keep = [...document.querySelectorAll('.strip')].map((s) => s.scrollLeft);
  render();
  document.querySelectorAll('.strip').forEach((s, i) => { if (i < 2) s.scrollLeft = keep[i] ?? 0; });
});

// ── 輸出 ──
function render() {
  const c = state.chart, dg = c.dayGan;
  const cyc = c.luck.cycles[state.luck];
  const birthYear = new Date(c.clock).getUTCFullYear();
  const yr = B.annualPillar(state.year, dg, birthYear);
  const dayVoid = c.pillars[2].kongwang;

  // 欄位順序：時、日、月、年｜大運、流年
  const cols = [3, 2, 1, 0].map((i) => ({ ...c.pillars[i], head: c.pillars[i].label, day: i === 2 }));
  const ext = (gz, head) => ({ ...B.pillarDetail(gz, dg), head, ext: true, shensha: null });
  cols.push(ext(cyc.gz, `大運<br>${cyc.age}歲`), ext(yr.gz, `流年<br>${yr.year}`));
  const cls = (p, extra = '') => {
    const k = [p.day ? 'day' : p.ext ? 'ext' : '', extra].filter(Boolean).join(' ');
    return k ? ` class="${k}"` : '';
  };
  const row = (label, fn, extra = '') => `<tr><th scope="row">${label}</th>${cols.map((p) => `<td${cls(p, extra)}>${fn(p)}</td>`).join('')}</tr>`;
  const lines = (arr) => arr.map((x) => `<div>${x}</div>`).join('') || '<span class="dim">—</span>';

  const table = `<div class="scroll"><table class="chart">
    <thead><tr><th scope="col"></th>${cols.map((p) => `<th scope="col"${cls(p)}>${p.head}</th>`).join('')}</tr></thead><tbody>
    ${row('主星', (p) => (p.day ? `<b>${c.gender === 'male' ? '元男' : '元女'}</b>` : B.SHISHEN[p.shishen]))}
    ${row('天干', (p) => `<span class="big e${p.ganWuxing}">${B.GAN[p.gan]}</span>`)}
    ${row('地支', (p) => `<span class="big e${p.zhiWuxing}${!p.day && dayVoid.includes(p.zhi) ? ' void' : ''}">${B.ZHI[p.zhi]}</span>`)}
    ${row('藏干', (p) => lines(p.hidden.map((h) => `<span class="e${h.wuxing}">${B.GAN[h.gan]}${B.WUXING[h.wuxing]}</span>`)), 'small')}
    ${row('副星', (p) => lines(p.hidden.map((h) => B.SHISHEN[h.shishen])), 'small')}
    ${row('納音', (p) => p.nayin, 'small')}
    ${row('星運', (p) => B.CHANGSHENG[p.xingyun], 'small')}
    ${row('自坐', (p) => B.CHANGSHENG[p.zizuo], 'small')}
    ${row('空亡', (p) => p.kongwang.map((z) => B.ZHI[z]).join(''), 'small')}
    ${row('神煞', (p) => (p.shensha ? lines(p.shensha.map((s) => s.replace('貴人', ''))) : '<span class="dim">—</span>'), 'small')}
  </tbody></table></div>`;

  // 摘要
  const b = new Date(c.clock);
  const lk = c.luck, o = lk.offset, st = new Date(lk.start);
  const solar = c.input.trueSolar && c.input.longitude != null
    ? `<dt>真太陽時</dt><dd>${pad(new Date(c.local).getUTCHours())}:${pad(new Date(c.local).getUTCMinutes())}（較鐘錶時間 ${c.solarOffsetMin >= 0 ? '+' : '−'}${Math.abs(c.solarOffsetMin).toFixed(1)} 分）</dd>` : '';
  const summary = `<section class="panel">
    <header><h2>${c.pillars.map((p) => gzEl(p.gz)).join(' ')}</h2>${state.example ? '<span class="tag">範例命盤</span>' : ''}</header>
    <dl class="facts">
      <dt>出生</dt><dd>${b.getUTCFullYear()} 年 ${b.getUTCMonth() + 1} 月 ${b.getUTCDate()} 日 ${pad(b.getUTCHours())}:${pad(b.getUTCMinutes())}（UTC${c.tz >= 0 ? '+' : '−'}${Math.abs(c.tz)}）・${c.gender === 'male' ? '男' : '女'}</dd>
      ${solar}
      <dt>節氣</dt><dd>${c.prevJie.name} ${fmt(c.prevJie.utc, c.tz)} 之後，${c.nextJie.name} ${fmt(c.nextJie.utc, c.tz)} 之前</dd>
      <dt>起運</dt><dd>大運${lk.forward ? '順' : '逆'}行，出生後 ${o.years} 年 ${o.months} 個月 ${o.days} 天起運（${st.getUTCFullYear()} 年 ${st.getUTCMonth() + 1} 月，虛歲 ${lk.startAge} 歲）</dd>
      <dt>胎元</dt><dd>${gzEl(c.taiyuan)}</dd>
    </dl></section>`;

  const wx = c.wuxing;
  const wuxing = `<section class="panel"><header><h2>五行</h2><small>八字個數・含藏干個數・月令旺衰</small></header>
    <div class="wx">${B.WUXING.map((n, i) => `<div><b class="e${i}">${n}</b><span>${wx.count.surface[i]}・${wx.count.withHidden[i]}</span><span class="st">${wx.state[i]}</span></div>`).join('')}</div></section>`;

  const luck = `<section class="panel"><header><h2>大運</h2><small>虛歲・起始年・十神</small></header>
    <div class="strip">${lk.cycles.map((x, i) => `<button type="button" class="cell" data-luck="${i}" aria-pressed="${i === state.luck}">
      <small>${x.age}歲</small><small>${x.startYear}</small><b>${gzEl(x.gz)}</b><small>${B.SHISHEN[x.shishen]}</small><small>${B.CHANGSHENG[x.changsheng]}</small></button>`).join('')}</div></section>`;

  const years = Array.from({ length: 10 }, (_, i) => B.annualPillar(cyc.startYear + i, dg, birthYear));
  const annual = `<section class="panel"><header><h2>流年</h2><small>${B.gzName(cyc.gz)}運 ${cyc.startYear}–${cyc.endYear}</small></header>
    <div class="strip">${years.map((y) => `<button type="button" class="cell" data-year="${y.year}" aria-pressed="${y.year === state.year}">
      <small>${y.year}</small><small>${y.age}歲</small><b>${gzEl(y.gz)}</b><small>${B.SHISHEN[y.shishen]}</small></button>`).join('')}</div></section>`;

  let monthly = '';
  if (state.year >= 1901 && state.year <= 2099) {
    const ms = B.monthlyPillars(state.year, dg);
    monthly = `<section class="panel"><header><h2>流月</h2><small>${state.year} ${B.gzName(yr.gz)}年・各月自節氣起算</small></header>
      <div class="strip">${ms.map((m) => `<div class="cell"><small>${m.term}</small><small>${fmt(m.utc, c.tz).split(' ')[0]}</small><b>${gzEl(m.gz)}</b><small>${B.SHISHEN[m.shishen]}</small></div>`).join('')}</div></section>`;
  }

  const rel = B.relations([...c.pillars.map((p, i) => ({ label: '年月日時'[i], gz: p.gz })), { label: '運', gz: cyc.gz }, { label: '歲', gz: yr.gz }]);
  const chips = (a) => (a.length ? a.map((t) => `<span>${esc(t)}</span>`).join('') : '<span class="dim">無</span>');
  const hints = `<section class="panel"><header><h2>合沖刑害</h2><small>四柱加上所選大運（運）、流年（歲）</small></header>
    <dl class="hints"><dt>天干</dt><dd>${chips(rel.gan)}</dd><dt>地支</dt><dd>${chips(rel.zhi)}</dd><dt>整柱</dt><dd>${chips(rel.pillar)}</dd></dl></section>`;

  $('#result').innerHTML = summary
    + `<section class="panel"><header><h2>命盤</h2><small>地支加虛線底：落在日柱空亡</small></header>${table}</section>`
    + wuxing + luck + annual + monthly + hints;
}

// 開啟時先顯示一張範例命盤
$('#f-date').value = '2000-01-01';
$('#f-time').value = '12:00';
run(readForm(), true);

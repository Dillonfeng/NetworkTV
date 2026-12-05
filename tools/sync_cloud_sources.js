#!/usr/bin/env node
/*
 * 把云图（畅享TV）全量频道源补充进 tv_ui.html —— 按项目新增策略执行
 *
 * 用法：
 *   node tools/sync_cloud_sources.js               只体检出报告（不动文件）
 *   node tools/sync_cloud_sources.js --apply       写入 tv_ui.html
 *   node tools/sync_cloud_sources.js --min=480     新增频道最低真实高度（默认 480）
 *
 * 策略：
 *   1) 已有同名频道：把云图里缺失的备源（HTTP m3u8 / 咪咕）实测后追加，最多 1 条 HTTP + 全部缺失咪咕；
 *      不改原有源、不改画质标签。
 *   2) 目录新频道：实测可播且真实高度 >= --min 才入库；同名（含 CCTV-5+ 这类标点差异）不重复。
 *   3) 分类推断：省份接口命中省份优先 → 该 tagId 下现有频道分类众数 → 「其他」。
 *   4) 所有候选都走应用自身的 /probe、/migu 链路实测，与真实播放同一条代理。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const UI = path.join(ROOT, 'tv_ui.html');
const SRC = path.join(__dirname, '_cloud_sources.json');
const CACHE = path.join(__dirname, '_probe_cache.json');
const LOCAL = 'http://127.0.0.1:8321';
const APPLY = process.argv.includes('--apply');
const MIN_ARG = process.argv.find(a => /^--min=\d+$/.test(a));
const MIN_Q = MIN_ARG ? Number(MIN_ARG.split('=')[1]) : 480;
const MAX_HTTP_BACKUP = 1;

const CATS = ['央视', '卫视', '轮播', '综艺', '儿童动画', '热播剧集', '央视大剧', '古装剧情', '都市生活', '悬疑犯罪', '年代岁月', '军旅战争', '经典IP', '北京', '上海', '天津', '重庆', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '新疆', '港澳台', '境外', '其他'];

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function qNum(s) { const m = String(s || '').match(/(\d{3,4})/); return m ? Number(m[1]) : 0; }
function qualityOf(h) {
  if (h >= 2160) return '4K';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h > 0) return '480p';
  return '';
}
function normName(s) {
  return String(s || '').toLowerCase()
    .replace(/[\s\-_—·+（）()【】\[\]（）]/g, '')
    .replace(/(高清|超清|标清|hd)$/g, '');
}
// 去重更严：去掉「频道/综合/新闻/生活…」这类通用后缀，避免「余杭综合」与「余杭综合频道」重复入库
const TRAD = { '經': '经', '濟': '济', '廣': '广', '東': '东', '電': '电', '視': '视', '聞': '闻', '綜': '综', '頻': '频', '蕭': '萧', '縣': '县', '陽': '阳', '龍': '龙', '遊': '游', '娛': '娱', '樂': '乐', '劇': '剧', '華': '华', '國': '国', '際': '际', '財': '财', '灣': '湾', '門': '门' };
const SUFFIX = ['新闻综合', '综合频道', '生活频道', '新闻频道', '影视娱乐', '电视台', '频道', '综合', '新闻', '生活', '公共', '文化', '影视', '经济', '都市', '休闲', '民生', '纪录', '记录', '音乐', '购物', '剧场', '体育', '科教', '少儿', '影视剧', '一套', '二套', '三套', '四套'].sort((a, b) => b.length - a.length);
function coreName(s) {
  let x = String(s || '').toLowerCase().replace(/./g, c => TRAD[c] || c);
  x = x.replace(/[\s\-_—·+（）()【】\[\]（）]/g, '');
  let changed = true;
  while (changed) {
    changed = false;
    for (const suf of SUFFIX) {
      if (x.length > suf.length && x.slice(-suf.length) === suf) { x = x.slice(0, -suf.length); changed = true; }
    }
  }
  return x;
}
const CAT_FIX = { '文山综合': '云南' }; // 云图北京接口误把文山综合归到北京
const SKIP_NEW = new Set(['数码时代']); // 与「之江记录」共用 channel012 同一条流，避免两个台显示同一画面
async function mapLimit(arr, limit, fn) {
  const ret = new Array(arr.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
    for (;;) {
      const k = idx++;
      if (k >= arr.length) return;
      ret[k] = await fn(arr[k], k);
    }
  });
  await Promise.all(workers);
  return ret;
}

const CH_RE = /\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]/g;
function parseCH(html) {
  const blocks = [];
  let m;
  CH_RE.lastIndex = 0;
  while ((m = CH_RE.exec(html))) {
    blocks.push({ start: m.index, end: CH_RE.lastIndex, text: m[0], name: m[1], logo: m[2], cat: m[3], quality: m[4], tag: m[5], src: m[6] });
  }
  return blocks;
}
function hasUrl(src, u) { return src.indexOf(u) >= 0; }
function hasMigu(src, pid) { return new RegExp('migu\\?pid=' + pid + '(?:[&#|]|$)').test(src); }

// 云图条目 → 候选源（按声明画质降序）：{ kind:'migu'|'http', value, q }
function candidatesOf(e) {
  const out = [];
  const seen = new Set();
  const labels = [];
  for (const s of e.sources || []) {
    const q = qNum(s.quality) || qNum(s.qualityName);
    labels.push({ src: String(s.src || ''), q });
  }
  labels.sort((a, b) => b.q - a.q);
  for (const x of labels) {
    const mm = x.src.match(/^miguhd:\/\/(\d+)/i);
    if (mm) {
      const key = 'm' + mm[1];
      if (!seen.has(key)) { seen.add(key); out.push({ kind: 'migu', value: mm[1], q: x.q }); }
    } else if (/^https?:\/\//i.test(x.src) && /m3u8/i.test(x.src)) {
      const key = 'h' + x.src;
      if (!seen.has(key)) { seen.add(key); out.push({ kind: 'http', value: x.src, q: x.q }); }
    }
  }
  return out;
}

let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch (e) { cache = {}; }
let cacheDirty = 0;
function saveCache(force) {
  cacheDirty++;
  if (!force && cacheDirty % 20 !== 0) return;
  try { fs.writeFileSync(CACHE, JSON.stringify(cache)); } catch (e) {}
}

async function verifyMigu(pid) {
  const key = 'migu:' + pid;
  if (cache[key]) return cache[key];
  let v = { ok: false, why: 'unknown' };
  for (let attempt = 0; attempt < 2 && !v.ok; attempt++) {
    try {
      const r = await fetch(`${LOCAL}/migu?pid=${pid}`, { signal: AbortSignal.timeout(25000) });
      const body = r.status === 200 ? await r.text() : '';
      if (r.status === 200 && body.indexOf('#EXTM3U') >= 0) v = { ok: true, h: 0, q: 0 };
      else v = { ok: false, why: 'http ' + r.status + ' len=' + body.length };
    } catch (e) { v = { ok: false, why: String(e.message || e).slice(0, 50) }; }
    if (!v.ok) await sleep(700);
  }
  cache[key] = v; saveCache();
  return v;
}
async function verifyHttp(url) {
  const key = 'http:' + url;
  if (cache[key]) return cache[key];
  let v = { ok: false, why: 'unknown' };
  try {
    const r = await fetch(`${LOCAL}/probe?u=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(45000) });
    const j = await r.json();
    const x = j.results && j.results[0];
    if (x && x.ok) v = { ok: true, h: x.h || 0, codec: x.codec || '', need: x.need || 0 };
    else v = { ok: false, why: (x && (x.reason || 'bad')) || 'no result' };
  } catch (e) { v = { ok: false, why: String(e.message || e).slice(0, 50) }; }
  cache[key] = v; saveCache();
  return v;
}

(async () => {
  if (!fs.existsSync(SRC)) { console.error('缺少 ' + SRC + '，先跑 tools/scan_cloud_sources.js'); process.exit(1); }
  const cloud = JSON.parse(fs.readFileSync(SRC, 'utf8')).channels || [];
  let html = fs.readFileSync(UI, 'utf8');
  const blocks = parseCH(html);
  const byName = new Map();
  for (const b of blocks) {
    if (!byName.has(b.name)) byName.set(b.name, []);
    byName.get(b.name).push(b);
  }
  console.log(`CH 条目=${blocks.length}（唯一名 ${byName.size}）  云图频道=${cloud.length}  min=${MIN_Q}`);

  // tagId -> 现有频道分类众数
  const tagVotes = new Map();
  for (const e of cloud) {
    const bs = byName.get(e.name);
    if (!bs) continue;
    for (const t of e.tagIds || []) {
      if (!tagVotes.has(t)) tagVotes.set(t, {});
      const v = tagVotes.get(t);
      v[bs[0].cat] = (v[bs[0].cat] || 0) + 1;
    }
  }
  const topVote = (t) => {
    const v = tagVotes.get(t) || {};
    let best = '', n = -1;
    for (const k in v) if (v[k] > n) { n = v[k]; best = k; }
    return best;
  };
  const GEO = new Set(['北京', '上海', '天津', '重庆', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '新疆', '港澳台', '境外']);
  const catOf = (e) => {
    if (CAT_FIX[e.name]) return CAT_FIX[e.name];
    for (const p of e.provs || []) if (CATS.includes(p)) return p;
    // 省份接口没命中时，tag 众数只信「主题类」，地理类会张冠李戴（如文山综合被判成北京），归「其他」
    for (const t of e.tagIds || []) {
      const c = topVote(t);
      if (c && !GEO.has(c)) return c;
    }
    return '其他';
  };

  // ===== 1) 已有频道：补备源 =====
  const jobs = [];
  for (const e of cloud) {
    const bs = byName.get(e.name);
    if (!bs || !bs.length) continue;
    for (const b of bs) {
      const cands = candidatesOf(e).filter(c =>
        c.kind === 'migu' ? !hasMigu(b.src, c.value) : !hasUrl(b.src, c.value));
      if (cands.length) jobs.push({ e, b, cands });
    }
  }
  console.log(`已有频道待补备源=${jobs.length}，开始实测 …`);
  let done = 0;
  const enrichPass = [];
  await mapLimit(jobs, 4, async (job) => {
    const add = [];
    let httpAdded = 0;
    for (const c of job.cands) {
      if (c.kind === 'http' && httpAdded >= MAX_HTTP_BACKUP) continue;
      const v = c.kind === 'migu' ? await verifyMigu(c.value) : await verifyHttp(c.value);
      if (v.ok) {
        if (c.kind === 'http' && !(v.h > 0)) continue;
        add.push(c);
        if (c.kind === 'http') httpAdded++;
      }
    }
    if (add.length) enrichPass.push({ ...job, add });
    done++;
    if (done % 20 === 0) console.log(`  备源实测 ${done}/${jobs.length}，通过 ${enrichPass.length}`);
    await sleep(60);
  });
  console.log(`已有频道可补备源=${enrichPass.length}（失败 ${jobs.length - enrichPass.length}）`);

  // ===== 2) 新频道 =====
  const existNorm = new Set([...byName.keys()].map(coreName));
  const batchNorm = new Set();
  const news = [];
  for (const e of cloud) {
    if (!e.name || e.type === 'carouse') continue;
    if (byName.has(e.name)) continue;
    if (SKIP_NEW.has(e.name)) continue;
    if (existNorm.has(coreName(e.name)) || batchNorm.has(coreName(e.name))) continue;
    const cands = candidatesOf(e);
    if (!cands.length) continue;
    // 源已存在于 CH（挂在别的名字下）也视为重复
    if (cands.some(c => c.kind === 'http' ? html.indexOf(c.value) >= 0 : html.indexOf('pid=' + c.value) >= 0)) continue;
    batchNorm.add(coreName(e.name));
    news.push({ e, cands });
  }
  console.log(`待验证新增频道=${news.length}，开始实测 …`);
  let nd = 0;
  const newPass = [];
  await mapLimit(news, 4, async (job) => {
    for (const c of job.cands) {
      let ok = false, h = 0, q = c.q;
      if (c.kind === 'migu') {
        const v = await verifyMigu(c.value);
        ok = v.ok; h = c.q; // 咪咕画质取声明值
      } else {
        const v = await verifyHttp(c.value);
        ok = v.ok; h = v.h;
      }
      if (ok && h >= MIN_Q) {
        newPass.push({ e: job.e, kind: c.kind, value: c.value, q: q || h, h });
        break;
      }
    }
    nd++;
    if (nd % 20 === 0) console.log(`  新增实测 ${nd}/${news.length}，通过 ${newPass.length}`);
    await sleep(60);
  });
  console.log(`新增可入库=${newPass.length}（实测失败/不达标 ${news.length - newPass.length}）`);

  saveCache(true);
  // 同一路流只保留一个频道（不同名字指向同一 m3u8 时，后一个视为重复）
  const list = newPass.slice().sort((a, b) => (b.h - a.h) || a.e.name.localeCompare(b.e.name, 'zh'));
  const usedStream = new Set();
  const finalNew = [];
  for (const x of list) {
    const key = x.kind === 'migu' ? 'p' + x.value : x.value;
    if (usedStream.has(key)) continue;
    usedStream.add(key);
    finalNew.push(x);
  }
  const report = {
    at: new Date().toISOString(),
    minQ: MIN_Q,
    ch: blocks.length,
    cloud: cloud.length,
    enrich: enrichPass.map(x => ({ name: x.b.name, cat: x.b.cat, add: x.add.map(c => c.kind + ':' + c.value) })),
    added: finalNew.map(x => ({ name: x.e.name, id: x.e.id, kind: x.kind, value: x.value, h: x.h, q: qualityOf(x.h), cat: catOf(x.e) })),
  };
  try { fs.writeFileSync(path.join(__dirname, '_sync_cloud_report.json'), JSON.stringify(report, null, 1)); } catch (e) {}
  if (!APPLY) {
    console.log('\n样例（备源）:', enrichPass.slice(0, 10).map(x => x.b.name + ' +' + x.add.map(c => c.kind + ':' + c.value.slice(0, 40)).join(',')).join(' | '));
    console.log('样例（新增）:', finalNew.slice(0, 20).map(x => `${x.e.name}(${x.h}p,${catOf(x.e)},${x.kind})`).join(' | '));
    console.log('\n未加 --apply，未修改文件。');
    return;
  }

  // ===== 写回 =====
  const edits = [];
  for (const x of enrichPass) {
    const b = x.b;
    let src = b.src;
    for (const c of x.add) {
      if (c.kind === 'migu' && !hasMigu(src, c.value)) src += '|' + LOCAL + '/migu?pid=' + c.value;
      if (c.kind === 'http' && !hasUrl(src, c.value)) src += '|' + c.value;
    }
    if (src === b.src) continue;
    const rel = b.text.lastIndexOf('"' + b.src + '"');
    if (rel < 0) continue;
    const abs = b.start + rel + 1;
    edits.push({ from: abs, to: abs + b.src.length, text: src });
  }
  edits.sort((a, b) => b.from - a.from);
  let changed = 0;
  for (const ed of edits) { html = html.slice(0, ed.from) + ed.text + html.slice(ed.to); changed++; }

  let addText = '';
  for (const x of finalNew) {
    const e = x.e;
    const q = qualityOf(x.h) || '480p';
    const cat = catOf(e);
    const tag = (x.h >= 720) ? 'HD' : 'SD';
    const name = e.name.replace(/"/g, '');
    const logo = /^https?:\/\//.test(e.logo || '') ? e.logo : '';
    const src = x.kind === 'migu' ? (LOCAL + '/migu?pid=' + x.value) : x.value;
    addText += '[\n  "' + name + '",\n  "' + logo + '",\n  "' + cat + '",\n  "' + q + '",\n  "' + tag + '",\n  "' + src + '"\n],\n';
    changed++;
  }
  if (addText) html = html.replace(/var CH=\[\r?\n/, 'var CH=[\n' + addText);

  fs.writeFileSync(UI, html);
  console.log(`\n已写入 tv_ui.html：备源 ${enrichPass.length} 条，新增频道 ${finalNew.length} 条，共 ${changed} 处变更。`);
  console.log('下一步：node tools/_syntax_check.js && npm.cmd run dist');
})();

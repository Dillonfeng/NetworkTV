/*
 * 频道自更新模块（主进程后台任务）
 *
 * 每月一次扫描云图目录，用应用自身的解析链路实测新增频道，结果写成可写目录下的增量补丁
 * channels.json，由 tv_ui.html 启动时合并。打包后 app.asar 只读，所以补丁必须外置。
 *
 * 规则与 tools/sync_channels.js 一致：
 *   - 新增：目录里有、界面没有，且 /car 或 /cntv 能解析出可播地址
 *   - 保留：界面里有，即使目录已无，只要能解析就不动（如《花千骨》）
 *   - 移除：连续两次实测失败才隐藏（状态在 sync_state.json），恢复可播会自动取消
 *   - 播放优先：检测到在播放就等待，不抢带宽
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const tls = require('tls');

const HOST = 'http://nowtv-new.xiaoyouzb.cn';
const PORT = 8321;
const LOCAL = 'http://127.0.0.1:' + PORT;
const UA = 'Mozilla/5.0';
const TAG_MAX = 220;
const IDLE_WAIT_MAX_MS = 30 * 60 * 1000;
const IDLE_POLL_MS = 30 * 1000;
const BUSY_WINDOW_MS = 90 * 1000;
const MIN_HEIGHT = 720; // 自动收录新频道的最低分辨率（质量优先，低于此档不收）
const MIN_BITRATE = 1500000; // 最低码率 1.5Mbps：分辨率达标但码率太低（如 460kbps 的“720p”）也是垃圾，不收
const BLACKLIST_FILES = ['removed_channels.json', 'audit_removed2.json', 'audit_removed3.json'];

let dataDir = null;
let ffmpeg = 'ffmpeg';
let uiFile = path.join(__dirname, 'tv_ui.html');
let logFn = function () {};
let stopped = false;
let busyAt = 0;

function init(opt) {
  opt = opt || {};
  if (opt.dataDir) dataDir = opt.dataDir;
  if (opt.ffmpeg) ffmpeg = opt.ffmpeg;
  if (opt.uiFile) uiFile = opt.uiFile;
  if (opt.log) logFn = opt.log;
}
function log(msg) { try { logFn(msg); } catch (e) {} }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function stop() { stopped = true; }
function markBusy() { busyAt = Date.now(); }
function isBusy() { return Date.now() - busyAt < BUSY_WINDOW_MS; }

function patchFile() { return path.join(dataDir, 'channels.json'); }
function stateFile() { return path.join(dataDir, 'sync_state.json'); }
function currentMonth() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function readJson(file, def) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return def; }
}
function readPatch() {
  const p = readJson(patchFile(), null);
  if (!p || typeof p !== 'object') return { added: [], removed: [], relabel: [] };
  return {
    updatedAt: p.updatedAt || '',
    lastMonth: p.lastMonth || '',
    added: Array.isArray(p.added) ? p.added : [],
    removed: Array.isArray(p.removed) ? p.removed : [],
    relabel: Array.isArray(p.relabel) ? p.relabel : [],
    report: p.report || null
  };
}

// ---- 云图目录 ----
function catalogSign() {
  const t = Math.floor(Date.now() / 1000);
  return { nwtime: t, sign: crypto.createHash('md5').update('fungolive' + t).digest('hex') };
}
function decodeCatalog(data) {
  let s = String(data).slice(2);
  s = s.slice(0, 20) + s.slice(21);
  return Buffer.from(s, 'base64').toString('utf8');
}
async function getTag(tagId) {
  const { nwtime, sign } = catalogSign();
  const u = HOST + '/channel/get_tag_list?tagId=' + tagId + '&nwtime=' + nwtime + '&sign=' + sign + '&uid=&s_ver=1.1.5';
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  const j = await r.json();
  if (!j || j.code !== 0 || typeof j.data !== 'string') return [];
  try { return JSON.parse(decodeCatalog(j.data)); } catch (e) { return []; }
}
async function scanCatalog() {
  const map = new Map();
  for (let t = 0; t <= TAG_MAX; t++) {
    if (stopped) break;
    let arr = [];
    try { arr = await getTag(t); } catch (e) { /* 单个 tag 失败不影响整体 */ }
    for (const it of arr) {
      const id = String(it.contentId || '');
      if (!id) continue;
      if (!map.has(id)) map.set(id, { id: id, name: it.tvName || it.title || '', type: it.playType || '', logo: it.tvLogo || it.coverUrl || '', tagId: t });
    }
    await sleep(120);
  }
  return [...map.values()];
}

// ---- 界面现有频道 ----
function parseCH(html) {
  const blocks = [];
  const re = /\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]/g;
  let m;
  while ((m = re.exec(html))) {
    const mc = m[6].match(/\/car\?tvId=(\d+)/);
    const mn = m[6].match(/\/cntv\?tvId=(\d+)/);
    if (!mc && !mn) continue;
    blocks.push({ name: m[1], cat: m[3], quality: m[4], tag: m[5], src: m[6], id: (mc || mn)[1], kind: mc ? 'car' : 'cntv' });
  }
  return blocks;
}

// ---- 删除黑名单：之前审计判死（FROZEN/UNREACH/SEG_FAIL/THIN…）的频道名，
// 同步时不再自动收录，避免把删掉的低质量频道又加回来 ----
function loadBlacklist() {
  const names = new Set();
  for (const f of BLACKLIST_FILES) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8'));
      const arr = Array.isArray(j) ? j : (j && j.results) || [];
      for (const x of arr) if (x && x.name) names.add(x.name);
    } catch (e) { /* 打包后若文件缺失则跳过，不阻断同步 */ }
  }
  return names;
}

// ---- 实测 ----
// 预判轮播是否有直链：网页型（cj1nym）要靠 Edge 抓取，单条十几秒且串行排他，
// 批量同步时会让整轮卡住，所以只自动收录有直链的
// ---- 网络基线守卫（公司/校园网关会按 SNI 对个别域名直接 RST，不能当成「源失效」）----
// 判定原则：先看对照站是否通；对照不通=整体断网；对照通而目标不通=链路拦截，本轮结果不可用于判死频道
const NET_BASELINE_HOSTS = [
  'www.baidu.com',
  'app.litenews.cn',
  'alivealone302.litenews.cn',
  'tstreamlive302.iqilu.com',
  'stream3.hndt.com'
];
function tlsHandshake(host) {
  return new Promise((resolve) => {
    const s = tls.connect({ host: host, port: 443, servername: host, timeout: 6000, rejectUnauthorized: false });
    let settled = false;
    const done = (v) => { if (settled) return; settled = true; try { s.destroy(); } catch (e) {} resolve(v); };
    s.on('secureConnect', () => done('ok'));
    s.on('error', (e) => done(e.code || 'ERR'));
    s.on('timeout', () => done('TIMEOUT'));
  });
}
async function netBaseline() {
  const blocked = [];
  let ok = 0;
  for (const h of NET_BASELINE_HOSTS) {
    const r = await tlsHandshake(h);
    if (r === 'ok') ok++; else blocked.push(h + '(' + r + ')');
  }
  if (ok === 0) return { offline: true, blocked: [] };
  return { offline: false, blocked: blocked };
}

async function precheckCar(id) {
  try {
    const r = await fetch('http://user.xiaoyouzb.net/p/get_current_carousel?tvId=' + id, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    const cur = j && Array.isArray(j.data) ? j.data[0] : null;
    if (!cur) return false;
    const direct = cur.videos && cur.videos[0] && cur.videos[0].url;
    const page = cur.videoHtml || '';
    return !!direct || page.indexOf('http://zgyj_vod/') === 0;
  } catch (e) { return false; }
}

async function verify(id, kind) {
  const url = LOCAL + '/' + kind + '?tvId=' + id;
  const deadline = Date.now() + 20000;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (Date.now() > deadline) break;
    const t0 = Date.now();
    try {
      const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(Math.max(2000, Math.min(15000, deadline - Date.now()))) });
      const loc = r.headers.get('location') || '';
      if (kind === 'cntv') {
        const body = r.status === 200 ? await r.text() : '';
        if (r.status === 200 && body.length > 500 && body.indexOf('guid=') >= 0) return { ok: true, ms: Date.now() - t0 };
      } else if (r.status === 302 && /\/proxy\?/.test(loc)) {
        return { ok: true, ms: Date.now() - t0 };
      }
      // 502/404 是确定性失败（该 id 走不了这条链路），重试没有意义
      if (r.status === 502 || r.status === 404) return { ok: false, why: 'resolve ' + r.status, ms: Date.now() - t0 };
      if (attempt === 2) return { ok: false, why: 'resolve ' + r.status, ms: Date.now() - t0 };
    } catch (e) {
      if (attempt === 2) return { ok: false, why: String(e.message || e).slice(0, 60), ms: Date.now() - t0 };
    }
    await sleep(1500);
  }
  return { ok: false, why: 'unknown', ms: 0 };
}

// 仓库只有 ffmpeg，没有 ffprobe：解一帧，从 stderr 的流信息里取分辨率
function probeHeight(m3u8) {
  return new Promise((resolve) => {
    let out = '', done = false;
    const p = spawn(ffmpeg, ['-hide_banner', '-i', m3u8, '-frames:v', '1', '-f', 'null', '-'], { windowsHide: true });
    const finish = (v) => { if (done) return; done = true; try { p.kill(); } catch (e) {} resolve(v); };
    const timer = setTimeout(() => finish(0), 8000);
    p.stderr.on('data', (d) => { out += d; });
    p.on('error', () => { clearTimeout(timer); finish(0); });
    p.on('close', () => {
      clearTimeout(timer);
      const ms = [...out.matchAll(/(\d{3,4})x(\d{3,4})/g)];
      finish(ms.length ? Math.max(...ms.map((x) => Number(x[2]))) : 0);
    });
  });
}

// 解析 HLS master playlist，提取每个清晰度流的声明码率/分辨率与子地址
function parseMaster(text, baseUrl) {
  const out = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].indexOf('#EXT-X-STREAM-INF') !== 0) continue;
    const bwM = lines[i].match(/BANDWIDTH=(\d+)/);
    const resM = lines[i].match(/RESOLUTION=(\d+)x(\d+)/);
    let uri = '';
    for (let j = i + 1; j < lines.length; j++) {
      const t = lines[j].trim();
      if (!t || t[0] === '#') continue;
      uri = t; break;
    }
    if (!uri) continue;
    const abs = /^https?:\/\//.test(uri) ? uri : new URL(uri, baseUrl).href;
    out.push({ bw: bwM ? Number(bwM[1]) : 0, resH: resM ? Number(resM[2]) : 0, url: abs });
  }
  return out;
}

// 单流 media playlist 没有 BANDWIDTH 声明，按「中间分片字节数 / EXTINF 时长」实测码率，
// 否则轮播/VOD 这类单流源一律 bitrate=0 会被当成低质全部剔除
const SEG_MAX_BYTES = 8 * 1024 * 1024;
async function segBitrate(text, baseUrl) {
  try {
    // 单文件 + BYTERANGE 的清单下不准（整片会拉到几个 G），直接放弃
    if (String(text).indexOf('#EXT-X-BYTERANGE') >= 0) return 0;
    const lines = String(text).split(/\r?\n/);
    const segs = [];
    let dur = 0;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      if (t.indexOf('#EXTINF:') === 0) { dur = parseFloat(t.slice(8)) || 0; continue; }
      if (t[0] === '#') continue;
      if (dur > 0) {
        segs.push({ uri: /^https?:\/\//.test(t) ? t : new URL(t, baseUrl).href, dur: dur });
        dur = 0;
      }
    }
    if (!segs.length) return 0;
    // 取中间分片：首片常被截断、末片可能还没写完
    const pick = segs[Math.floor(segs.length / 2)];
    const r = await fetch(pick.uri, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    const len = Number(r.headers.get('content-length') || 0);
    if (len > SEG_MAX_BYTES) return 0;
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length) return 0;
    return Math.round((buf.length * 8) / Math.max(0.5, pick.dur));
  } catch (e) {
    return 0;
  }
}

// 质量探测：先拿 master 选最高码率流，再探测它的真实分辨率，返回 {height, bitrate}
// 不能只看标签或声明分辨率——源会谎报、会随时间降质（上次 720p 这次可能变 480p），
// 必须结合「最高码率流的真实分辨率」+「实际码率」两道门槛判断
async function probeQuality(m3u8) {
  try {
    const r = await fetch(m3u8, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    const text = await r.text();
    const streams = parseMaster(text, r.url);
    if (streams.length) {
      streams.sort((a, b) => b.bw - a.bw);
      const best = streams[0];
      const h = await probeHeight(best.url);
      return { height: h, bitrate: best.bw };
    }
    // 非 master（直接是 media playlist 或单流）：探测真实分辨率 + 实测分片码率
    const h = await probeHeight(m3u8);
    const bw = await segBitrate(text, r.url);
    return { height: h, bitrate: bw };
  } catch (e) {
    return { height: 0, bitrate: 0 };
  }
}

// ---- CNTV 4K 专区（1080p、未加密）----
// 云图目录不覆盖这批资源：它们是央视网「4K 专区」的节目，必须单独扫描。
// 接口 getLastVideoList4K 必须带 serviceId=cctv4k + cid，缺参数会返回 errcode 1100 拒绝访问；
// 返回 JSONP，每条形如一个节目（专辑），last_video.guid 就是最新一集的 4000 档播放 id。
// 4000 档是单流 media playlist，实测固定 1920x1080、约 2.9Mbps，且长期有效（无签名）。
const CNTV4K = {
  api: 'https://api.cntv.cn/NewVideo/getLastVideoList4K?serviceId=cctv4k&cid=CHAL1558416868484111',
  base: 'https://newcntv.qcloudcdn.com/asp/hls/4000/0303000a/3/default/',
  referer: 'https://tv.cctv.com/4K/index.shtml'
};
function cntv4kCat(fc, sc) {
  fc = String(fc || ''); sc = String(sc || '');
  if (fc === '纪录片' || fc === '科教' || fc === '新闻') return '纪录片';
  if (fc === '动画片' || fc === '青少') return '儿童动画';
  if (fc === '综艺') return '综艺';
  if (fc === '生活') return '其他';
  if (fc === '特别节目') {
    if (/综艺|音乐|戏曲/.test(sc)) return '综艺';
    if (/科教|文化/.test(sc)) return '纪录片';
    return '其他';
  }
  if (/古装|宫廷/.test(sc)) return '古装剧情';
  if (/革命|战争|军旅|谍战/.test(sc)) return '军旅战争';
  if (/都市|家庭|青春|爱情/.test(sc)) return '都市生活';
  if (/年代|农村|现代|生活|剧情|励志/.test(sc)) return '年代岁月';
  return '央视大剧';
}
async function scanCntv4k() {
  const out = [];
  for (let p = 1; p <= 6; p++) {
    let body = '';
    try {
      const r = await fetch(CNTV4K.api + '&p=' + p + '&n=50&t=jsonp&cb=Callback',
        { headers: { 'User-Agent': UA, Referer: CNTV4K.referer }, signal: AbortSignal.timeout(15000) });
      body = await r.text();
    } catch (e) { log('[sync] 4K 专区第 ' + p + ' 页失败: ' + e.message); break; }
    const i = body.indexOf('('); const j = body.lastIndexOf(')');
    let list = [];
    try { list = (JSON.parse(i >= 0 && j > i ? body.slice(i + 1, j) : body).data || {}).list || []; } catch (e) { break; }
    if (!list.length) break;
    list.forEach((x) => {
      const lv = x.last_video || {};
      const name = String(x.title || '').replace(/^《/, '').replace(/》$/, '').replace(/4K$/, '').replace(/\s+/g, ' ').trim();
      if (!name || !lv.guid) return;
      out.push({
        id: lv.guid, name: name, cat: cntv4kCat(x.fc, x.sc),
        quality: '1080p', tag: '轮播', logo: x.image || '',
        src: CNTV4K.base + lv.guid + '/4000.m3u8'
      });
    });
    if (list.length < 50) break;
    await sleep(200);
  }
  return out;
}
async function probe4k(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://tv.cctv.com/' }, signal: AbortSignal.timeout(8000) });
    if (r.status !== 200) return false;
    return (await r.text()).indexOf('#EXTM3U') >= 0;
  } catch (e) { return false; }
}

// 并发受限的 map，探测分辨率时用，避免一条条等超时
async function mapLimit(arr, limit, fn) {
  const ret = new Array(arr.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
    while (true) {
      const k = idx++;
      if (k >= arr.length) return;
      ret[k] = await fn(arr[k], k);
    }
  });
  await Promise.all(workers);
  return ret;
}
function qualityOf(h) {
  if (h >= 2160) return '4K';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h > 0) return '480p';
  return '';
}

// 播放中就等待，避免同步拉流和正在看的频道抢带宽
async function waitIdle() {
  const t0 = Date.now();
  while (isBusy()) {
    if (stopped || Date.now() - t0 > IDLE_WAIT_MAX_MS) return false;
    log('[sync] 播放中，推迟 ' + (IDLE_POLL_MS / 1000) + 's');
    await sleep(IDLE_POLL_MS);
  }
  return !stopped;
}

function topCat(votes) {
  let best = '', n = -1;
  for (const k in votes) { if (votes[k] > n) { n = votes[k]; best = k; } }
  return best;
}

async function runSync(opt) {
  opt = opt || {};
  if (!dataDir) throw new Error('channel_sync.init 未调用');
  stopped = false;
  const month = currentMonth();
  const prev = readPatch();
  if (!opt.force && prev.lastMonth === month) {
    return { skipped: true, reason: '本月已同步（' + month + '）' };
  }

  let html = '';
  try { html = fs.readFileSync(uiFile, 'utf8'); } catch (e) { return { error: '读取界面文件失败: ' + e.message }; }
  const blocks = parseCH(html);
  const byId = new Map(blocks.map((b) => [String(b.id), b]));
  const nameToCat = new Map(blocks.map((b) => [b.name, b.cat]));

  log('[sync] 扫描云图目录…');
  const catalog = await scanCatalog();
  if (stopped) return { aborted: true };
  log('[sync] 目录频道=' + catalog.length + '，界面条目=' + blocks.length);

  // tagId -> 该 tag 下已有频道所属分类的众数，用于给新增频道推断分类
  const tagVotes = new Map();
  for (const c of catalog) {
    const b = byId.get(c.id);
    if (!b) continue;
    if (!tagVotes.has(c.tagId)) tagVotes.set(c.tagId, {});
    const v = tagVotes.get(c.tagId);
    v[b.cat] = (v[b.cat] || 0) + 1;
  }

  const state = readJson(stateFile(), {}) || {};
  const failOf = (id) => (state[id] && state[id].fails) || 0;

  // ---- 新增候选：全量验证 ----
  const existNames = new Set(blocks.map((b) => b.name));
  const blacklist = loadBlacklist();
  log('[sync] 黑名单=' + blacklist.size + ' 条');
  const todo = catalog.filter((c) => c.name && !byId.has(c.id) && !existNames.has(c.name) && !blacklist.has(c.name));
  log('[sync] 待验证新增候选=' + todo.length);

  const passed = [];
  let newBad = 0;
  for (let i = 0; i < todo.length; i++) {
    if (!(await waitIdle())) return { aborted: true, reason: 'busy' };
    const c = todo[i];
    let kind = c.type === 'carouse' ? 'car' : 'cntv';
    // 目录里的普通直播条目（如 id=43 湖南卫视）不在现有解析链路内，直接跳过，
    // 否则会触发昂贵的网页抓取，一条要十几秒
    if (kind === 'cntv' && !/^60\d{4}$/.test(c.id)) { newBad++; continue; }
    if (kind === 'car' && !(await precheckCar(c.id))) { newBad++; continue; }
    let v = await verify(c.id, kind);
    if (!v.ok && kind === 'cntv') { // 直播条目也可能只走轮播链路
      if (!(await precheckCar(c.id))) { newBad++; continue; }
      const v2 = await verify(c.id, 'car');
      if (v2.ok) { kind = 'car'; v = v2; }
    }
    if (v.ok) {
      passed.push({ c: c, kind: kind });
      log('[sync] 解析 OK ' + c.id + ' ' + c.name + ' ' + v.ms + 'ms');
    } else {
      newBad++;
    }
    await sleep(200);
  }
  log('[sync] 解析通过=' + passed.length + '，链路不支持=' + newBad);

  // 质量探测：解析 master 选最高码率流，取真实分辨率 + 码率（不能只看标签，源会谎报/降质）
  const quals = await mapLimit(passed, 4, (x) => probeQuality(LOCAL + '/' + x.kind + '?tvId=' + x.c.id));
  const newAdded = [];
  let lowQ = 0;
  passed.forEach((x, i) => {
    const c = x.c;
    const q = quals[i];
    const h = q.height;
    // 质量优先：分辨率 >=720 且码率 >=1.5Mbps 才收；探测失败或降质的不收
    if (!h || h < MIN_HEIGHT || q.bitrate < MIN_BITRATE) { lowQ++; return; }
    const votes = tagVotes.get(c.tagId) || {};
    // 界面里没有同类样本时，轮播条目直接归「轮播」，不要塞进「其他」
    const cat = nameToCat.get(c.name) || topCat(votes) || (c.type === 'carouse' ? '轮播' : '其他');
    newAdded.push({
      id: c.id, kind: x.kind, name: c.name, logo: c.logo || '',
      cat: cat, quality: qualityOf(h), tag: x.kind === 'car' ? '轮播' : cat,
      src: LOCAL + '/' + x.kind + '?tvId=' + c.id
    });
  });
  log('[sync] 新增可入库=' + newAdded.length + '（不达标剔除=' + lowQ + '，探测过分辨率=' + quals.filter((q) => q.height > 0).length + '）');

  // ---- CNTV 4K 专区：云图目录覆盖不到，单独扫描并入新增 ----
  try {
    log('[sync] 扫描 CNTV 4K 专区…');
    const k4 = await scanCntv4k();
    const known = new Set([...blocks.map((b) => b.name), ...newAdded.map((a) => a.name), ...prev.added.map((a) => a.name)]);
    const cand = k4.filter((x) => !known.has(x.name));
    log('[sync] 4K 节目=' + k4.length + '，待验证=' + cand.length);
    const okList = await mapLimit(cand, 6, async (x) => ((await probe4k(x.src)) ? x : null));
    const good = okList.filter(Boolean);
    good.forEach((x) => newAdded.push(x));
    log('[sync] 4K 可用=' + good.length);
  } catch (e) {
    log('[sync] 4K 专区扫描失败: ' + e.message);
  }

  // ---- 重核已有新增：源会随时间降质（上次 720p 这次可能变 480p/低码率），重新探测剔除 ----
  const keptPrev = [];
  let droppedPrev = 0;
  for (const a of prev.added) {
    if (!a || !a.id) continue;
    if (!(await waitIdle())) return { aborted: true, reason: 'busy' };
    // 4K 专区条目是单流 media playlist、固定 1080p，走轻量 200 检查；
    // 用 probeQuality 会因 ffmpeg 8s 超时被误判降质而剔除
    if (String(a.src).indexOf('/asp/hls/4000/') >= 0) {
      if (await probe4k(a.src)) keptPrev.push(a);
      else { droppedPrev++; log('[sync] 4K 失效剔除 ' + a.name); }
      continue;
    }
    const q = await probeQuality(a.src);
    if (q.height >= MIN_HEIGHT && q.bitrate >= MIN_BITRATE) {
      keptPrev.push({ ...a, quality: qualityOf(q.height) });
    } else {
      droppedPrev++;
      log('[sync] 降质剔除 ' + a.id + ' ' + a.name + '（探测 ' + q.height + 'p/' + Math.round(q.bitrate / 1000) + 'kbps）');
    }
  }
  if (droppedPrev) log('[sync] 已有新增降质剔除=' + droppedPrev + '，保留=' + keptPrev.length);

  // ---- 现有条目复核：失败过的必查（便于自动恢复），其余按月轮转抽样 ----
  // 原先只查 state 里 fails>0 的 id，而 state 初始是空的、别处也不写失败计数，
  // 于是「连续两次失败才隐藏」永远触发不了。改成每月轮转实测一批，几个月覆盖全表。
  const net = await netBaseline();
  if (net.offline) { log('[sync] 网络不可用，本轮跳过复核'); return { aborted: true, reason: 'offline' }; }
  if (net.blocked.length) log('[sync] WARN 当前网络疑似按域名拦截：' + net.blocked.join(', ') + ' → 本轮失败不计入失效、不做移除');
  const SAMPLE_PER_RUN = 40;
  const failIds = Object.keys(state).filter((id) => id !== '__cursor' && state[id] && (state[id].fails || 0) > 0 && byId.has(id));
  const restIds = blocks.map((b) => String(b.id)).filter((id) => failIds.indexOf(id) < 0);
  const cursor = Number(state.__cursor) || 0;
  const sampleIds = failIds.slice();
  if (restIds.length) {
    const n = Math.min(SAMPLE_PER_RUN, restIds.length);
    for (let i = 0; i < n; i++) sampleIds.push(restIds[(cursor + i) % restIds.length]);
    state.__cursor = (cursor + n) % restIds.length;
  }
  const relabel = [];
  for (const id of sampleIds) {
    if (!(await waitIdle())) return { aborted: true, reason: 'busy' };
    const b = byId.get(id);
    if (!b) continue;
    if (!state[id] || typeof state[id] !== 'object') state[id] = { fails: 0 };
    const v = await verify(id, b.kind);
    if (v.ok) {
      state[id].fails = 0;
      state[id].checkedAt = new Date().toISOString().slice(0, 10);
      // 分辨率只用来校正画质标签：探测失败不算作频道失效（多源频道首源探测不到是常态）
      let h = 0;
      try { h = await probeHeight(String(b.src).split('|')[0]); } catch (e) {}
      const q = h ? qualityOf(h) : '';
      if (q && q !== b.quality) relabel.push({ id: id, name: b.name, quality: q });
      log('[sync] 复核 ' + id + ' ' + b.name + ' 解析OK ' + (h ? h + 'p' : '（分辨率未取到）'));
    } else if (net.blocked.length) {
      // 网络受限时失败不具备判定价值：不改状态，避免公司网关把好源误标死
      log('[sync] 复核 ' + id + ' ' + b.name + ' 跳过(网络拦截) ' + (v.why || ''));
    } else {
      state[id].fails = (state[id].fails || 0) + 1;
      state[id].checkedAt = new Date().toISOString().slice(0, 10);
      log('[sync] 复核 ' + id + ' ' + b.name + ' 失败(' + state[id].fails + ') ' + (v.why || ''));
    }
    await sleep(400);
  }
  const removed = net.blocked.length ? [] : Object.keys(state).filter((id) => id !== '__cursor' && state[id] && (state[id].fails || 0) >= 2);
  if (net.blocked.length) log('[sync] 因网络拦截，本轮不移除任何频道');

  // ---- 写补丁：旧新增按 id 合并，已被判定移除的剔除 ----
  const removedSet = new Set(removed);
  const merged = new Map();
  for (const a of keptPrev) {
    if (!a || !a.id) continue;
    if (removedSet.has(String(a.id))) continue;
    merged.set(String(a.id), a);
  }
  for (const a of newAdded) merged.set(String(a.id), a);

  const patch = {
    updatedAt: new Date().toISOString(),
    lastMonth: month,
    added: [...merged.values()],
    removed: removed,
    relabel: relabel,
    report: {
      catalog: catalog.length,
      candidates: todo.length,
      newOk: newAdded.length,
      newBad: newBad,
      sampled: sampleIds.length,
      removed: removed.length,
      dropped: droppedPrev
    }
  };
  fs.writeFileSync(patchFile(), JSON.stringify(patch, null, 1));
  fs.writeFileSync(stateFile(), JSON.stringify(state, null, 1));
  log('[sync] 完成：新增 ' + newAdded.length + '，失败 ' + newBad + '，抽样 ' + sampleIds.length + '，隐藏 ' + removed.length + ' -> ' + patchFile());
  return patch;
}

module.exports = {
  init: init,
  stop: stop,
  markBusy: markBusy,
  readPatch: readPatch,
  runSync: runSync,
  patchFile: patchFile,
  stateFile: stateFile
};

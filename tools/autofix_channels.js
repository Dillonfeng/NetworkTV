// 央视源自动体检 + 自动换源
// 用法:
//   node tools/autofix_channels.js            体检全部，FAIL 的自动换源并写回 tv_ui.html
//   node tools/autofix_channels.js --check    只体检不改文件
//   node tools/autofix_channels.js CCTV-13    只处理某台
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const HTML = 'tv_ui.html';
const POOL = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';

// 通过本地代理验收（代理内含 4 连接分段并发下载，才等于真实播放效果）
const USE_PROXY = !process.argv.includes('--direct');
if (USE_PROXY) process.env.NTV_NO_PREFETCH = '1';   // 验收时关预取，避免双重占带宽
try { require('../main.js'); } catch (e) {}
const PX = u => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);
const TARGET_SEC = 20;
const MARGIN_PASS = 1.3;
const MAX_SEG_MS = 8000;
const CAND_LIMIT = 45;   // 每台最多试多少个新候选
const CONC = 2;

const deadHost = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.|255\.)/;

function get(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    if (!/^https?:$/.test(x.protocol)) return resolve({ error: 'proto' });
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({
        method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 12000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
          msg.resume(); get(new URL(msg.headers.location, x).href, maxRedir - 1, timeout).then(resolve); return;
        }
        const c = []; let n = 0;
        msg.on('data', d => { n += d.length; c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), size: n, finalUrl: url, ms: Date.now() - t0 }));
        msg.on('error', () => resolve({ error: 'stremerr' }));
      });
    } catch (e) { return resolve({ error: e.message }); }
    r.on('error', e => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}
function parseSegs(text, baseUrl) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, baseUrl).href; } catch (e) { u = t; }
    out.push({ u, dur }); dur = 0;
  }
  return out;
}
async function expand(url) {
  const target = USE_PROXY ? PX(url) : url;
  const man = await get(target, 4, 12000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return null;
  const text = man.body.toString('utf8');
  let base = USE_PROXY ? target : (man.finalUrl || url);
  let segs = parseSegs(text, base);
  // 代理会把分片重写成 /proxy?u=... ，其 base 就是代理地址
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return null;
    let cu; try { cu = new URL(child, base).href; } catch (e) { cu = child; }
    const sub = await get(cu, 4, 12000);
    if (sub.error || sub.status !== 200 || !sub.body) return null;
    base = USE_PROXY ? cu : (sub.finalUrl || cu);
    segs = parseSegs(sub.body.toString('utf8'), base);
  }
  return segs.length ? { base, segs } : null;
}

async function quickCheck(url) {
  // 快速筛选：manifest + 最后 2 个分片，总预算 ~14s
  const t0 = Date.now();
  const ex = await expand(url);
  if (!ex) return false;
  const take = ex.segs.slice(-2);
  for (const s of take) {
    if (Date.now() - t0 > 14000) return false;
    const r = await get(s.u, 2, 6000);
    if (r.error || r.status !== 200 || !r.size) return false;
  }
  return true;
}

async function verify(url) {
  const r = { url, ok: false, margin: 0, maxSegMs: 0, fails: 0, kbps: 0, dur: 0, reason: '' };
  const t0 = Date.now();
  let content = 0, bytes = 0, ms = 0, fails = 0, maxSeg = 0, n = 0;
  const seen = new Set();
  let mf = 0;
  while (content < TARGET_SEC) {
    if (Date.now() - t0 > 100000) { r.reason = 'timeout'; break; }
    const ex = await expand(url);
    if (!ex) { fails++; mf++; if (mf >= 2) { r.reason = 'playlist 失败'; break; } await new Promise(x => setTimeout(x, 500)); continue; }
    mf = 0;
    const fresh = ex.segs.filter(s => !seen.has(s.u));
    if (!fresh.length) { await new Promise(x => setTimeout(x, 1000)); continue; }
    const pick = fresh[fresh.length - 1];
    const seg = await get(pick.u, 2, 25000);
    if (seg.error || seg.status !== 200 || !seg.size) { fails++; seen.add(pick.u); if (fails >= 3) { r.reason = '分片失败'; break; } continue; }
    seen.add(pick.u); n++; content += pick.dur; bytes += seg.size; ms += seg.ms;
    if (seg.ms > maxSeg) maxSeg = seg.ms;
    if (content >= TARGET_SEC) break;
  }
  r.margin = ms > 0 ? +(content * 1000 / ms).toFixed(2) : 0;
  r.maxSegMs = maxSeg; r.fails = fails; r.kbps = ms > 0 ? Math.round(bytes * 8 / ms) : 0;
  r.dur = n ? +(content / n).toFixed(1) : 0;
  if (!r.reason) {
    // 单片耗时门槛随片长自适应：必须快于该片内容时长的 85%
    const segLimit = Math.max(5000, Math.round((r.dur || 10) * 1000 * 0.85));
    if (content < TARGET_SEC) r.reason = '内容不足';
    else if (fails) r.reason = '有失败';
    else if (r.margin < MARGIN_PASS) r.reason = '余量 ' + r.margin + 'x';
    else if (maxSeg > segLimit) r.reason = '单片 ' + maxSeg + 'ms > ' + segLimit + 'ms';
    else { r.ok = true; r.reason = 'OK'; }
  }
  return r;
}

// ---------- 解析/写回 tv_ui.html ----------
function parseChannels() {
  const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith('"CCTV-') || !t.endsWith('",')) continue;
    const name = t.slice(1, -2);
    if (!/^CCTV-[0-9+]+$/.test(name)) continue;
    const ul = (lines[i + 5] || '').trim();
    if (!ul.endsWith('"')) continue;
    const raw = ul.slice(1, ul.endsWith('",') ? -2 : -1);
    if (raw.startsWith('dead:')) continue;
    const urls = raw.split('|').filter(u => /^https?:\/\//.test(u));
    out.push({ name, urls, lineNo: i + 5, resLine: i + 3 });
  }
  return out;
}
function writeBack(name, urls) {
  const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
  for (const ch of parseChannels()) {
    if (ch.name !== name) continue;
    const idx = ch.lineNo;
    const isLast = lines[idx].trim().endsWith('",');
    lines[idx] = '  "' + urls.join('|') + '"' + (isLast ? ',' : '');
    break;
  }
  fs.writeFileSync(HTML, lines.join('\r\n'), 'utf8');
}

// ---------- 候选池 ----------
const all = JSON.parse(fs.readFileSync(POOL, 'utf8'));
function candidatesFor(name) {
  const num = name.replace('CCTV-', '').replace('+', 'plus');
  const isPlus = num === 'plus';
  const n = parseInt(num, 10);
  const seen = new Set();
  const out = [];
  for (const e of all) {
    const u = e.stream_url || '';
    if (!/^https?:\/\//.test(u)) continue;
    const nm = (e.name || '').toUpperCase().replace(/\s/g, '');
    let hit = false;
    if (isPlus) hit = /CCTV5\+|CCTV5PLUS|CCTV-5\+/.test(nm);
    else {
      // 严格匹配：数字后不能跟数字、K、P 或中文（排除 4K/8K/5+ 和 CCTV4欧洲/美洲等）
      const re = new RegExp('CCTV[-_]?' + n + '(?![0-9KP\u4e00-\u9fa5])');
      hit = re.test(nm);
    }
    if (!hit) continue;
    if (u.indexOf('piccpndali.v.myalicdn.com') >= 0) continue; // 纯音频
    let host = '';
    try { host = new URL(u).hostname; } catch (x) { continue; }
    if (deadHost.test(host)) continue;
    if (seen.has(u)) continue;
    seen.add(u); out.push(u);
  }
  // 按 host 分组轮转，保证多样性；国内 CDN 优先（更快）
  const groups = {};
  out.forEach(u => { try { const h = new URL(u).hostname; (groups[h] = groups[h] || []).push(u); } catch (e) {} });
  const cnFirst = h => /chinamobile|cmvideo|gitv|^39\.|^117\.|^121\.|^124\.|^140\.|^58\.|^111\.|^120\.|^218\./.test(h) ? 1 : 0;
  const hosts = Object.keys(groups).sort((a, b) => cnFirst(b) - cnFirst(a));
  const res = [];
  let round = 0;
  while (res.length < 45) {
    let added = false;
    for (const h of hosts) {
      if (groups[h][round]) { res.push(groups[h][round]); added = true; }
      if (res.length >= 45) break;
    }
    if (!added) break;
    round++;
  }
  return res;
}

// ---------- 主流程 ----------
(async () => {
  const LOCK = 'tools/_autofix.lock';
  if (fs.existsSync(LOCK)) {
    const age = Date.now() - fs.statSync(LOCK).mtimeMs;
    if (age < 30 * 60 * 1000) { console.log('已有体检在运行（锁 ' + Math.round(age / 1000) + 's 前创建），退出'); return; }
  }
  fs.writeFileSync(LOCK, String(process.pid), 'utf8');
  const unlock = () => { try { fs.unlinkSync(LOCK); } catch (e) {} };
  process.on('exit', unlock);
  process.on('SIGINT', () => { unlock(); process.exit(0); });

  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  // 等代理就绪（同进程启动）
  if (USE_PROXY) {
    for (let i = 0; i < 25; i++) {
      const p = await get('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent('http://127.0.0.1:1/x'), 1, 2000);
      if (!p.error || p.error.indexOf('ECONNREFUSED') < 0) break;
      await new Promise(r => setTimeout(r, 300));
    }
    console.log('验收方式: 经本地代理（含 4 连接分段并发）');
  } else {
    console.log('验收方式: 直连源站（单连接）');
  }
  const only = args.find(a => /^CCTV/i.test(a));
  const fi = args.indexOf('--from');
  const fromName = fi >= 0 ? args[fi + 1] : null;
  let chs = parseChannels();
  if (fromName) {
    const k = chs.findIndex(c => c.name === fromName);
    if (k > 0) chs = chs.slice(k);
  }
  if (only) chs = chs.filter(c => c.name === only);
  console.log('体检 ' + chs.length + ' 台  标准: ' + TARGET_SEC + 's/余量>=' + MARGIN_PASS + 'x/单片<=' + MAX_SEG_MS + 'ms\n');

  const report = {};
  const total = chs.length;
  let seq = 0;
  const PROGRESS = 'tools/_progress.txt';
  const writeProgress = (cur, done) => {
    const pct = Math.round(done / total * 100);
    const bar = '█'.repeat(Math.round(pct / 5)) + '░'.repeat(20 - Math.round(pct / 5));
    const lines = [
      '进度: ' + done + '/' + total + '  [' + bar + '] ' + pct + '%',
      '当前: ' + (cur || '-'),
      '更新时间: ' + new Date().toLocaleTimeString('zh-CN'),
    ];
    for (const [n, l] of Object.entries(report)) {
      lines.push((l.length ? '✅ ' : '❌ ') + n + '  ' + (l.length ? l.map(x => x.margin + 'x').join(' / ') : '无可用源'));
    }
    try { fs.writeFileSync(PROGRESS, lines.join('\r\n'), 'utf8'); } catch (e) {}
  };
  writeProgress('启动', 0);

  for (const ch of chs) {
    seq++;
    writeProgress(ch.name, seq - 1);
    // 1. 现有源逐个验证
    const kept = [];
    for (const u of ch.urls) {
      const r = await verify(u);
      console.log((r.ok ? '✅' : '❌') + ' ' + ch.name + ' 现有 ' + r.margin + 'x maxSeg=' + r.maxSegMs + 'ms ' + r.reason);
      if (r.ok) kept.push({ url: u, margin: r.margin });
    }
    // 2. 只有全部现有源都不可用时才扫候选（有可用的就不再折腾）
    let added = 0;
    if (kept.length === 0 && !checkOnly) {
      const cands = candidatesFor(ch.name).filter(u => !ch.urls.includes(u)).slice(0, CAND_LIMIT);
      console.log('   ' + ch.name + ' 全部源不可用，扫 ' + cands.length + ' 个候选');
      for (const u of cands) {
        if (kept.length >= 3) break;
        if (!await quickCheck(u)) continue;      // 快速筛掉死源
        const r = await verify(u);               // 存活源再完整验证
        if (r.ok) {
          kept.push({ url: u, margin: r.margin });
          console.log('   ➕ ' + ch.name + ' 新增 ' + r.margin + 'x ' + r.kbps + 'kbps ' + u);
          added++;
        }
      }
    }
    report[ch.name] = kept;
    if (!checkOnly && kept.length) {
      kept.sort((a, b) => b.margin - a.margin);
      const urls = kept.map(k => k.url);
      // 用原有的不合格源兜底（最多 3 个），避免只剩单源无备份
      for (const u of ch.urls) { if (urls.length >= 3) break; if (!urls.includes(u)) urls.push(u); }
      writeBack(ch.name, urls);
      console.log('   💾 ' + ch.name + ' 写入 ' + urls.length + ' 源' + (added ? '（新增 ' + added + '）' : ''));
    }
    console.log('');
    writeProgress(ch.name, seq);
  }

  console.log('================ 结果 ================');
  let okN = 0;
  for (const [n, list] of Object.entries(report)) {
    if (list.length) { okN++; console.log('✅ ' + n + '  ' + list.map(x => x.margin + 'x').join(' / ')); }
    else console.log('❌ ' + n + '  无可用源');
  }
  console.log('\n可用 ' + okN + ' / ' + chs.length);
})();

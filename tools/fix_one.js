// 单台快速换源：node tools/fix_one.js CCTV-5
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const HTML = 'tv_ui.html';
const POOL = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const TARGET = 12, MARGIN = 1.25, MAXSEG = 9000, MAX_CAND = 24, WANT = 1;

function get(url, headers, timeout, maxRedir) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    if (!/^https?:$/.test(x.protocol)) return resolve({ error: 'proto' });
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({ method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 12000, headers: Object.assign({ 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }, headers || {}) }, (msg) => {
        const mr = maxRedir === undefined ? 4 : maxRedir;
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && mr > 0) {
          msg.resume(); get(new URL(msg.headers.location, x).href, headers, timeout, mr - 1).then(resolve); return;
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
  const man = await get(url, {}, 10000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return null;
  const text = man.body.toString('utf8');
  let base = man.finalUrl, segs = parseSegs(text, base);
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return null;
    const sub = await get(new URL(child, base).href, {}, 10000);
    if (sub.error || sub.status !== 200 || !sub.body) return null;
    base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  return segs.length ? { base, segs } : null;
}
async function quick(url) {
  const ex = await expand(url);
  if (!ex) return false;
  const s = ex.segs[ex.segs.length - 1];
  const r = await get(s.u, {}, 12000);
  return r.status === 200 && r.size > 2048;
}
async function verify(url) {
  const r = { ok: false, margin: 0, maxSegMs: 0, fails: 0, kbps: 0, reason: '' };
  const t0 = Date.now();
  let content = 0, bytes = 0, ms = 0, fails = 0, maxSeg = 0;
  const seen = new Set(); let mf = 0;
  while (content < TARGET) {
    if (Date.now() - t0 > 32000) { r.reason = 'timeout'; break; }
    const ex = await expand(url);
    if (!ex) { fails++; if (++mf >= 2) { r.reason = 'playlist'; break; } await new Promise(x => setTimeout(x, 400)); continue; }
    mf = 0;
    const fresh = ex.segs.filter(s => !seen.has(s.u));
    if (!fresh.length) { await new Promise(x => setTimeout(x, 800)); continue; }
    const pick = fresh[fresh.length - 1];
    const seg = await get(pick.u, {}, 20000);
    if (seg.error || seg.status !== 200 || !seg.size) { fails++; seen.add(pick.u); if (fails >= 3) { r.reason = 'seg'; break; } continue; }
    if (seg.ms > 14000) { r.reason = '单片过慢'; break; }
    seen.add(pick.u); content += pick.dur; bytes += seg.size; ms += seg.ms;
    if (seg.ms > maxSeg) maxSeg = seg.ms;
  }
  r.margin = ms > 0 ? +(content * 1000 / ms).toFixed(2) : 0;
  r.maxSegMs = maxSeg; r.fails = fails; r.kbps = ms > 0 ? Math.round(bytes * 8 / ms) : 0;
  if (!r.reason) {
    if (content < TARGET) r.reason = '内容不足';
    else if (fails) r.reason = '有失败';
    else if (r.margin < MARGIN) r.reason = '余量 ' + r.margin + 'x';
    else if (maxSeg > MAXSEG) r.reason = '单片 ' + maxSeg + 'ms';
    else { r.ok = true; r.reason = 'OK'; }
  }
  return r;
}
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
    out.push({ name, urls: raw.split('|').filter(u => /^https?:\/\//.test(u)), lineNo: i + 5 });
  }
  return out;
}
function writeBack(name, urls) {
  const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
  for (const ch of parseChannels()) {
    if (ch.name !== name) continue;
    const has = lines[ch.lineNo].trim().endsWith('",');
    lines[ch.lineNo] = '  "' + urls.join('|') + '"' + (has ? ',' : '');
    break;
  }
  fs.writeFileSync(HTML, lines.join('\r\n'), 'utf8');
}
const all = JSON.parse(fs.readFileSync(POOL, 'utf8'));
function candsFor(name) {
  const isPlus = name === 'CCTV-5+';
  const n = isPlus ? 5 : parseInt(name.replace('CCTV-', ''), 10);
  const re = isPlus ? /CCTV5\+|CCTV5PLUS/ : new RegExp('CCTV[-_]?' + n + '(?![0-9])');
  const seen = new Set(), out = [];
  for (const e of all) {
    const u = e.stream_url || '';
    if (!/^https?:\/\//.test(u) || u.indexOf('myalicdn') >= 0) continue;
    const nm = (e.name || '').toUpperCase().replace(/\s/g, '');
    if (!re.test(nm)) continue;
    let h; try { h = new URL(u).hostname; } catch (x) { continue; }
    if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(h)) continue;
    if (seen.has(u)) continue;
    seen.add(u); out.push(u);
  }
  const groups = {};
  out.forEach(u => { try { const h = new URL(u).hostname; (groups[h] = groups[h] || []).push(u); } catch (e) {} });
  const cn = h => /chinamobile|cmvideo|gitv|^39\.|^117\.|^121\.|^124\.|^140\.|^58\.|^111\.|^120\.|^218\./.test(h) ? 1 : 0;
  const hosts = Object.keys(groups).sort((a, b) => cn(b) - cn(a));
  const res = []; let round = 0;
  while (res.length < MAX_CAND) {
    let added = false;
    for (const h of hosts) { if (groups[h][round]) { res.push(groups[h][round]); added = true; } if (res.length >= MAX_CAND) break; }
    if (!added) break;
    round++;
  }
  return res;
}

(async () => {
  const name = process.argv[2];
  if (!name) { console.log('用法: node tools/fix_one.js CCTV-5'); return; }
  const chs = parseChannels();
  const ch = chs.find(c => c.name === name);
  if (!ch) { console.log('找不到 ' + name); return; }
  console.log(name + ' 现有 ' + ch.urls.length + ' 源');
  const kept = [];
  for (const u of ch.urls) {
    const r = await verify(u);
    console.log((r.ok ? '✅' : '❌') + ' ' + r.margin + 'x maxSeg=' + r.maxSegMs + ' ' + r.reason + '  ' + u);
    if (r.ok) kept.push({ url: u, margin: r.margin });
  }
  if (!kept.length) {
    const cands = candsFor(name).filter(u => !ch.urls.includes(u));
    console.log('扫 ' + cands.length + ' 个候选 (4并发快筛)');
    let i = 0;
    while (i < cands.length && kept.length < WANT) {
      const batch = cands.slice(i, i + 4); i += 4;
      const qs = await Promise.all(batch.map(u => quick(u)));
      const alive = batch.filter((u, k) => qs[k]);
      if (!alive.length) continue;
      const vs = await Promise.all(alive.map(u => verify(u)));
      for (let k = 0; k < vs.length; k++) {
        if (vs[k].ok && kept.length < WANT) {
          kept.push({ url: alive[k], margin: vs[k].margin });
          console.log('➕ ' + vs[k].margin + 'x ' + vs[k].kbps + 'kbps ' + alive[k]);
        }
      }
    }
  }
  if (kept.length) {
    kept.sort((a, b) => b.margin - a.margin);
    const urls = kept.map(k => k.url);
    for (const u of ch.urls) { if (urls.length >= 3) break; if (!urls.includes(u)) urls.push(u); }
    writeBack(name, urls);
    console.log('💾 ' + name + ' 写入 ' + urls.length + ' 源: ' + kept.map(k => k.margin + 'x').join(' / '));
  } else {
    console.log('❌ ' + name + ' 无可用源（保持原样）');
  }
})();

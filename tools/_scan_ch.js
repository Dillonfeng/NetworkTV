// 单频道候选真速扫描：单连接拉真实分片，比 速度/码率 余量
// 用法: node tools/_scan_ch.js CCTV-3 [并发=6]
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const JSON_PATH = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const name = (process.argv[2] || 'CCTV-3').toUpperCase();
const CONC = +(process.argv[3] || 6);

function get(url, timeout, redir) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      hostname: x.hostname, port: x.port, path: x.pathname + x.search, method: 'GET',
      timeout: timeout || 12000, headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' },
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && (redir === undefined ? 5 : redir) > 0) {
        res.resume();
        get(new URL(res.headers.location, x).href, timeout, (redir === undefined ? 5 : redir) - 1).then(resolve);
        return;
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ms: Date.now() - t0, finalUrl: url }));
      res.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    });
    req.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    req.end();
  });
}
function segs(text, base) {
  const out = []; let d = 0;
  for (const l of text.split(/\r?\n/)) {
    const t = l.trim();
    if (t.startsWith('#EXTINF:')) { d = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    out.push({ u: new URL(t, base).href, d }); d = 0;
  }
  return out;
}

async function test(src) {
  const man = await get(src, 12000);
  if (man.error || man.status !== 200 || !man.body) return { src, bad: man.error || ('http ' + man.status) };
  let text = man.body.toString('utf8');
  let base = man.finalUrl;
  if (!text.includes('#EXTM3U')) return { src, bad: 'not hls' };
  if (text.includes('#EXT-X-STREAM-INF')) {
    const ls = text.split(/\r?\n/); let c = null;
    for (let i = 0; i < ls.length; i++) if (ls[i].includes('#EXT-X-STREAM-INF') && ls[i + 1]) { c = ls[i + 1].trim(); break; }
    if (!c) return { src, bad: 'no variant' };
    const cu = new URL(c, base).href;
    const s = await get(cu, 12000);
    if (s.status !== 200 || !s.body) return { src, bad: 'variant ' + s.status };
    text = s.body.toString('utf8'); base = s.finalUrl;
  }
  const list = segs(text, base);
  if (!list.length) return { src, bad: 'no seg' };
  // 取最后 2 片，只测 1 片够快就评判
  const pick = list[list.length - 1];
  const r = await get(pick.u, 20000);
  if (r.error || r.status !== 200 || !r.body || !r.body.length) return { src, bad: 'seg ' + (r.error || r.status) };
  const kbpsRate = pick.d ? Math.round(r.body.length * 8 / pick.d / 1000) : 0;
  const kbpsDown = Math.round(r.body.length * 8 / r.ms);
  const margin = pick.d ? +(r.ms / (pick.d * 1000)).toFixed(2) : 0;  // 耗时/片长，越小越好
  return { src, ok: true, dur: pick.d, size: r.body.length, ms: r.ms, rate: kbpsRate, down: kbpsDown, margin, final: r.finalUrl || src };
}

(async () => {
  const db = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const num = name.replace('CCTV-', '').replace(/\+/g, '\\+');
  const re = new RegExp('CCTV[-_]?' + num + '(?![0-9KP+p\\u4e00-\\u9fa5])');
  const cands = [], seen = new Set();
  for (const it of db) {
    const n = it.name || '';
    if (!re.test(n)) continue;
    if (/4K|8K/i.test(n)) continue;
    const u = it.stream_url || it.url;
    if (!u || !/^https?:\/\//.test(u)) continue;
    if (/^(https?:\/\/)(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u)) continue;
    if (/myalicdn\.com\/audio|piccpndali/i.test(u)) continue;
    let host; try { host = new URL(u).hostname; } catch (e) { continue; }
    const key = host + u.replace(/^https?:\/\/[^/]+/, '').slice(0, 40);
    if (seen.has(key)) continue;
    seen.add(key);
    cands.push(u);
  }
  console.log(name + ' 候选 ' + cands.length + ' 条，并发 ' + CONC + '，开始真速扫描...\n');
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < cands.length) {
      const my = cands[idx++];
      let r;
      try { r = await test(my); } catch (e) { r = { src: my, bad: e.message }; }
      results.push(r);
      if (r.ok) console.log('✅ ' + r.margin + 'x  ' + r.rate + 'kbps  ' + r.size + 'B/' + r.dur + 's  ' + r.src.slice(0, 90));
      else console.log('❌ ' + (r.bad || '') + '  ' + my.slice(0, 80));
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  const good = results.filter((r) => r.ok).sort((a, b) => a.margin - b.margin);
  console.log('\n===== 可用源按稳定性排序（margin=耗时/片长，越小越好）=====');
  good.slice(0, 10).forEach((r, i) => console.log((i + 1) + '. ' + r.margin + 'x  ' + r.rate + 'kbps  ' + r.src));
  if (good.length >= 3) {
    console.log('\n建议写入前 3:');
    console.log(good.slice(0, 3).map((r) => r.src).join('|'));
  }
})();

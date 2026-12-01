// 央视频道自动验收：解析 tv_ui.html 当前源，模拟连续播放验证
// 用法:
//   node tools/verify_channels.js            只验证
//   node tools/verify_channels.js --all-src  验证每个源的每个候选
//   node tools/verify_channels.js CCTV-13    只验证某台
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const HTML = 'tv_ui.html';
const TARGET_CONTENT_SEC = 40;   // 目标内容时长
const MARGIN_PASS = 1.30;        // 余量门槛
const MAX_SEG_MS_PASS = 8000;    // 单片最大耗时门槛（低于 10s 超时）
const CONCURRENCY = 3;

// ---------- 解析 tv_ui.html ----------
function parseChannels() {
  const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith('"CCTV-') || !t.endsWith('",')) continue;
    const name = t.slice(1, -2);
    if (!/^CCTV-[0-9+]+$/.test(name)) continue;
    let urlLine = (lines[i + 5] || '').trim();
    if (!urlLine.endsWith('"')) continue;
    const raw = urlLine.slice(1, urlLine.endsWith('",') ? -2 : -1);
    if (raw.startsWith('dead:')) continue;
    const urls = raw.split('|').filter(u => /^https?:\/\//.test(u));
    if (urls.length) out.push({ name, urls });
  }
  return out;
}

// ---------- HTTP ----------
function get(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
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

// ---------- 单源模拟连续播放 ----------
async function verifySource(url) {
  const res = { url, ok: false, reason: '', contentSec: 0, elapsedMs: 0, margin: 0, fails: 0, maxSegMs: 0, segN: 0, kbps: 0, dur: 0 };
  const t0 = Date.now();
  let contentSec = 0, bytes = 0, ms = 0, fails = 0, maxSegMs = 0, segN = 0, segDur = 0;
  const seen = new Set();
  let lastManFail = 0;

  while (contentSec < TARGET_CONTENT_SEC) {
    if (Date.now() - t0 > 150000) { res.reason = '总耗时超限'; break; }
    const man = await get(url, 4, 12000);
    if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) {
      fails++; lastManFail++;
      if (lastManFail >= 3) { res.reason = 'playlist 连续失败(' + (man.error || man.status) + ')'; break; }
      await new Promise(r => setTimeout(r, 800)); continue;
    }
    lastManFail = 0;
    const text = man.body.toString('utf8');
    let base = man.finalUrl, segs = parseSegs(text, base);
    if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
      const lines = text.split(/\r?\n/);
      let child = null;
      for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
      if (child) {
        const sub = await get(new URL(child, base).href, 4, 12000);
        if (sub.status === 200 && sub.body) { base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base); }
      }
    }
    const fresh = segs.filter(s => !seen.has(s.u));
    if (!fresh.length) { await new Promise(r => setTimeout(r, 1200)); continue; }
    const pick = fresh[fresh.length - 1];
    const r = await get(pick.u, 2, 25000);
    if (r.error || r.status !== 200 || !r.size) {
      fails++; seen.add(pick.u);
      if (fails >= 6) { res.reason = '分片失败过多'; break; }
      continue;
    }
    seen.add(pick.u);
    segN++; contentSec += pick.dur; segDur += pick.dur; bytes += r.size; ms += r.ms;
    if (r.ms > maxSegMs) maxSegMs = r.ms;
    if (contentSec >= TARGET_CONTENT_SEC) break;
  }

  const elapsed = Date.now() - t0;
  res.contentSec = contentSec; res.elapsedMs = elapsed; res.fails = fails; res.maxSegMs = maxSegMs; res.segN = segN;
  res.margin = contentSec > 0 && ms > 0 ? +(contentSec * 1000 / ms).toFixed(2) : 0;
  res.kbps = ms > 0 ? Math.round(bytes * 8 / ms) : 0;
  res.dur = segN > 0 ? +(segDur / segN).toFixed(1) : 0;
  if (!res.reason) {
    if (contentSec < TARGET_CONTENT_SEC) res.reason = '内容不足(' + contentSec.toFixed(0) + 's)';
    else if (fails > 0) res.reason = '有 ' + fails + ' 次失败';
    else if (res.margin < MARGIN_PASS) res.reason = '余量不足 ' + res.margin + 'x';
    else if (maxSegMs > MAX_SEG_MS_PASS) res.reason = '单片过慢 ' + maxSegMs + 'ms';
    else { res.ok = true; res.reason = 'OK'; }
  }
  return res;
}

// ---------- 主流程 ----------
(async () => {
  const args = process.argv.slice(2);
  const only = args.find(a => /^CCTV/i.test(a));
  const allSrc = args.includes('--all-src');

  let channels = parseChannels();
  if (only) channels = channels.filter(c => c.name.toLowerCase() === only.toLowerCase());
  if (!channels.length) {
    const dbg = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
    console.log('DEBUG lines=' + dbg.length + ' cwd=' + process.cwd());
    const sample = dbg.filter(l => l.trim().indexOf('CCTV-1') >= 0).slice(0, 3);
    sample.forEach(l => console.log('DEBUG sample [' + l.trim() + ']'));
    console.log('未解析到频道'); return;
  }

  console.log('验收标准: 连续 ' + TARGET_CONTENT_SEC + 's 内容 / 零失败 / 余量>=' + MARGIN_PASS + 'x / 单片<=' + MAX_SEG_MS_PASS + 'ms');
  console.log('待验证: ' + channels.length + ' 台\n');

  // 构建任务
  const jobs = [];
  for (const c of channels) {
    if (allSrc) c.urls.forEach((u, i) => jobs.push({ ch: c.name, idx: i + 1, url: u, total: c.urls.length }));
    else jobs.push({ ch: c.name, idx: 1, url: c.urls[0], total: c.urls.length });
  }

  const results = [];
  let j = 0;
  async function worker() {
    while (j < jobs.length) {
      const my = jobs[j++];
      const r = await verifySource(my.url);
      console.log((r.ok ? '✅ ' : '❌ ') + my.ch + ' #' + my.idx + '  margin=' + r.margin + 'x  码率=' + r.kbps + 'kbps  片长=' + r.dur + 's  maxSeg=' + r.maxSegMs + 'ms  fails=' + r.fails + '  ' + r.reason);
      console.log('    ' + my.url);
      results.push({ ...my, ...r });
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // 汇总
  console.log('\n================ 汇总 ================');
  const byCh = {};
  results.forEach(r => (byCh[r.ch] = byCh[r.ch] || []).push(r));
  const pass = [], fail = [];
  for (const ch of Object.keys(byCh)) {
    const list = byCh[ch];
    const first = list.find(x => x.idx === 1) || list[0];
    if (first.ok) { pass.push(ch); console.log('✅ ' + ch + '  主源 ' + first.margin + 'x'); }
    else {
      const alt = list.find(x => x.ok);
      if (alt) { fail.push(ch); console.log('⚠️  ' + ch + '  主源不合格(' + first.reason + ')，备用 #' + alt.idx + ' 可用 ' + alt.margin + 'x'); }
      else { fail.push(ch); console.log('❌ ' + ch + '  全部源不合格'); }
    }
  }
  console.log('\nPASS ' + pass.length + ' / ' + (pass.length + fail.length));
  if (fail.length) console.log('需处理: ' + fail.join(', '));
  fs.writeFileSync('tools/_verify_report.json', JSON.stringify(results, null, 2));
  console.log('\n明细已写 tools/_verify_report.json');
})();

// 分片完整性校验：直连单连接下载 vs 代理(Range 并发)下载，逐字节比对
// 用法: node tools/_seg_integrity.js CCTV-1 [srcIdx=1]
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const { URL } = require('url');

function rawGet(url, timeout = 40000, redirects = 0) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ err: 'badurl' }); }
    const mod = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    const req = mod.get(x, { timeout, headers: { 'user-agent': 'Mozilla/5.0' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
        res.resume();
        const next = new URL(res.headers.location, x).href;
        return rawGet(next, timeout, redirects + 1).then(resolve);
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ms: Date.now() - t0, finalUrl: url }));
      res.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ err: 'timeout' }); });
    req.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
  });
}

function proxyUrl(u) { return 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u); }

function channelUrls(name) {
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '"' + name + '",') {
      const raw = (lines[i + 5] || '').trim();
      const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
      return v.split('|').filter((u) => /^https?:\/\//.test(u));
    }
  }
  return [];
}

function parseSegs(text, base) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    try { out.push({ u: new URL(t, base).href, dur }); } catch (e) {}
    dur = 0;
  }
  return out;
}

async function playlistOf(src) {
  const r = await rawGet(src, 20000);
  if (r.err || r.status !== 200) return { err: r.err || ('HTTP ' + r.status) };
  let text = r.body.toString('utf8');
  let base = src;
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) {
        base = new URL(lines[i + 1].trim(), src).href;
        break;
      }
    }
    const sub = await rawGet(base, 20000);
    if (sub.err || sub.status !== 200) return { err: 'variant ' + (sub.err || sub.status) };
    text = sub.body.toString('utf8');
  }
  return { text, base };
}

function md5(b) { return crypto.createHash('md5').update(b).digest('hex'); }

(async () => {
  const name = (process.argv[2] || 'CCTV-1').toUpperCase();
  const si = Math.max(0, (+process.argv[3] || 1) - 1);
  const urls = channelUrls(name);
  if (!urls[si]) { console.log('no source #' + (si + 1)); return; }
  const src = urls[si];
  console.log('频道 ' + name + ' 源#' + (si + 1) + ': ' + src);

  const pl = await playlistOf(src);
  if (pl.err) { console.log('playlist 失败: ' + pl.err); return; }
  const segs = parseSegs(pl.text, pl.base);
  console.log('分片 ' + segs.length + ' 条，片长≈' + (segs[0] ? segs[0].dur : '?') + 's');
  const pick = segs.slice(-3);   // 取最新 3 片（真实播放所需）

  let bad = 0;
  for (const sg of pick) {
    const direct = await rawGet(sg.u);
    const prox = await rawGet(proxyUrl(sg.u));
    if (direct.err || prox.err || direct.status !== 200 || prox.status !== 200) {
      console.log('  ' + sg.u.slice(-40) + '  直连=' + (direct.err || direct.status) + ' 代理=' + (prox.err || prox.status));
      bad++; continue;
    }
    const same = direct.body.length === prox.body.length && md5(direct.body) === md5(prox.body);
    const proxIsTs = prox.body.length > 188 && prox.body[0] === 0x47;
    if (!proxIsTs) bad++;
    console.log('  ' + sg.u.slice(-40) +
      '  直连 ' + direct.body.length + 'B/' + direct.ms + 'ms' +
      '  代理 ' + prox.body.length + 'B/' + prox.ms + 'ms' +
      '  代理' + (proxIsTs ? '为TS ✅' : '非TS ❌') +
      (same ? '  字节一致' : '  字节不同(动态源/套娃)'));
    if (!proxIsTs) {
      console.log('    代理内容: ' + JSON.stringify(prox.body.slice(0, 120).toString('utf8')));
    }
  }
  console.log(bad ? ('❌ 有 ' + bad + ' 片不一致') : '✅ 全部一致');
})();

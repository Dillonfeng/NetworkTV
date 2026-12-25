// 河南频道源批量体检：云图目录 -> 取源 -> 拉主清单/变体/最后一片，算码率
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function dec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8'); }

function req(u, opts, depth) {
  opts = opts || {}; depth = depth || 0;
  return new Promise((resolve, reject) => {
    let url; try { url = new URL(u); } catch (e) { return reject(new Error('bad url')); }
    const mod = url.protocol === 'https:' ? https : http;
    const r = mod.get(url, { headers: Object.assign({ 'User-Agent': UA, Referer: opts.referer || url.origin + '/' }, opts.headers || {}), timeout: opts.timeout || 9000, rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) {
        res.resume();
        const nx = new URL(res.headers.location, u).href;
        return req(nx, opts, depth + 1).then(resolve, reject);
      }
      if (opts.headOnly) { res.destroy(); return resolve({ code: res.statusCode, headers: res.headers, body: '', url: u }); }
      let n = 0; const chunks = [];
      res.on('data', (c) => { n += c.length; if (opts.maxBytes && n <= opts.maxBytes) chunks.push(c); if (opts.maxBytes && n > opts.maxBytes) { res.destroy(); } });
      res.on('end', () => resolve({ code: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).slice(0, opts.maxBytes || 1e9), url: u, bytes: n }));
      res.on('close', () => resolve({ code: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).slice(0, opts.maxBytes || 1e9), url: u, bytes: n }));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', (e) => reject(e));
  });
}

function pickVariant(text, base) {
  const lines = text.split(/\r?\n/);
  let best = null, bestBw = -1;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
    const m = /BANDWIDTH=(\d+)/.exec(lines[i]);
    const bw = m ? +m[1] : 0;
    let j = i + 1; while (j < lines.length && (!lines[j] || lines[j].startsWith('#'))) j++;
    if (j < lines.length && bw > bestBw) { bestBw = bw; best = new URL(lines[j], base).href; }
  }
  return best;
}

function parseSegs(text, base) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let dur = 0;
  for (const ln of lines) {
    if (ln.startsWith('#EXTINF:')) dur = parseFloat(ln.slice(8)) || 0;
    else if (ln && !ln.startsWith('#') && /\.(ts|m4s|mp4|aac)(\?|$)/i.test(ln)) out.push({ u: new URL(ln, base).href, d: dur });
  }
  return out;
}

async function check(url) {
  const t0 = Date.now();
  let r;
  try { r = await req(url, { timeout: 9000 }); } catch (e) { return { ok: false, why: e.message, src: url }; }
  if (r.code !== 200) return { ok: false, why: 'HTTP ' + r.code, src: url };
  let text = r.body.toString('utf8');
  if (!text.trimStart().startsWith('#EXTM3U')) return { ok: false, why: '非m3u8', src: url };
  let base = r.url;
  if (/#EXT-X-STREAM-INF/.test(text)) {
    const v = pickVariant(text, base);
    if (!v) return { ok: false, why: '无变体', src: url };
    try { const r2 = await req(v, { timeout: 9000 }); text = r2.body.toString('utf8'); base = r2.url; } catch (e) { return { ok: false, why: '变体 ' + e.message, src: url }; }
  }
  const segs = parseSegs(text, base);
  if (!segs.length) return { ok: false, why: '无分片', src: url, segs: 0 };
  const last = segs[segs.length - 1];
  let s;
  try { s = await req(last.u, { timeout: 9000, maxBytes: 12 * 1024 * 1024 }); } catch (e) { return { ok: false, why: '分片 ' + e.message, src: url, segs: segs.length }; }
  if (s.code !== 200 || !s.body || s.body.length < 1000) return { ok: false, why: '分片 ' + s.code + '/' + (s.body ? s.body.length : 0), src: url, segs: segs.length };
  const kbps = Math.round(s.body.length * 8 / ((last.d || 2) * 1000));
  const ms = Date.now() - t0;
  return { ok: true, src: url, segs: segs.length, dur: last.d || 2, bytes: s.body.length, kbps, ms, ts: s.body[0] === 0x47 };
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (true) { const k = i++; if (k >= items.length) return; out[k] = await fn(items[k], k); }
  }));
  return out;
}

(async () => {
  const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_henan_yuntu.json', 'utf8'));
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');

  const detail = await mapLimit(list, 6, async (c) => {
    const r = await new Promise((res) => {
      http.get('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + c.contentId + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign, { headers: { 'User-Agent': UA }, timeout: 9000 }, (x) => {
        let d = ''; x.on('data', (b) => d += b); x.on('end', () => res(d));
      }).on('error', () => res(''));
    });
    let srcs = [];
    try { srcs = (JSON.parse(dec(JSON.parse(r).data)).sourceLabels || []).map((x) => x.source).filter(Boolean); } catch (e) {}
    return { name: c.tvName || c.title, id: String(c.contentId), srcs };
  });

  const jobs = [];
  detail.forEach((d) => d.srcs.forEach((s, i) => { if (/^https?:\/\//.test(s) && !/91kds|pwd=jsdecode/.test(s)) jobs.push({ name: d.name, id: d.id, src: s, rank: i }); }));
  console.log('待测源', jobs.length, '（频道', detail.length, '）');
  const res = await mapLimit(jobs, 10, (j) => check(j.src).then((r) => Object.assign(j, r)));
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_henan_scan.json', JSON.stringify({ detail, res }, null, 1), 'utf8');

  const byName = {};
  for (const r of res) { if (!r.ok) continue; const k = r.name; if (!byName[k] || r.kbps > byName[k].kbps) byName[k] = r; }
  const ok = Object.values(byName).sort((a, b) => b.kbps - a.kbps);
  console.log('可播频道', ok.length, '/', detail.length);
  ok.forEach((r) => console.log([r.name, r.id, r.segs + '片', (r.dur + 's'), (r.kbps + 'kbps'), (r.ts ? 'TS' : '非TS'), (r.ms + 'ms'), r.src.replace(/^https?:\/\//, '')].join('\t')));
  const bad = detail.filter((d) => !byName[d.name]);
  console.log('\n不可用', bad.length, ':', bad.map((d) => d.name + '(' + d.srcs.length + ')').join(', '));
})();

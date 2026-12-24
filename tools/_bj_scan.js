// 北京区县融媒体扫描：云图省列表 -> 按省拉台 -> 逐台取源 -> 逐源判定首个分片
// 判定口径同 tools/_judge.js：入口跟随 3xx -> #EXTM3U -> 首个分片 200 才算可播
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HOST = 'nowtv-new.xiaoyouzb.net';

function dec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8'); }
function ytGet(p) {
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  const full = p + (p.indexOf('?') >= 0 ? '&' : '?') + 'uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign;
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    const rq = http.get({ host: HOST, path: full, headers: { 'User-Agent': UA }, timeout: 12000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c);
      r.on('end', () => { try { fin(JSON.parse(d)); } catch (e) { fin({ code: -1, raw: d.slice(0, 120) }); } });
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ code: -2, err: 'timeout' }); });
    rq.on('error', (e) => fin({ code: -3, err: e.message }));
  });
}
function get(url, depth, maxBytes) {
  return new Promise((res) => {
    let u; try { u = new URL(url); } catch (e) { return res({ err: 'badurl' }); }
    const lib = u.protocol === 'https:' ? https : http;
    let req;
    try {
      req = lib.get(url, { headers: { 'User-Agent': UA, 'Referer': u.origin + '/' }, timeout: 12000 }, (r) => {
        const code = r.statusCode;
        if ([301, 302, 303, 307, 308].includes(code) && r.headers.location && depth < 6) {
          r.resume();
          let nx; try { nx = new URL(r.headers.location, url).toString(); } catch (e) { return res({ err: 'badloc', code }); }
          return get(nx, depth + 1, maxBytes).then((x) => res(Object.assign(x, { hops: (x.hops || 0) + 1 })));
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < (maxBytes || 200000)) d += c; });
        r.on('end', () => res({ code, ct: r.headers['content-type'] || '', body: d, final: url, hops: depth || 0 }));
      });
    } catch (e) { return res({ err: e.message }); }
    req.on('timeout', () => { try { req.destroy(); } catch (e) {} res({ err: 'timeout' }); });
    req.on('error', (e) => res({ err: e.message }));
  });
}
function firstSeg(body, base) {
  const lines = body.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  if (!lines.length) return null;
  const p = lines.find((l) => /\.(ts|m4s|aac|mp4|m3u8)(\?|$)/i.test(l)) || lines[0];
  try { return new URL(p, base).toString(); } catch (e) { return null; }
}
async function judge(entry) {
  const r0 = await get(entry, 0, 300000);
  if (r0.err) return { verdict: 'ERR', note: r0.err };
  let body = r0.body, final = r0.final, code = r0.code, hops = r0.hops || 0;
  if (/\.flv(\?|$)/i.test(final) && code === 200) return { verdict: 'OK', hops, code, seg: 'flv200', final };
  let seg = null, segCode = null;
  for (let i = 0; i < 3; i++) {
    if (!/^#EXTM3U/i.test(body.trim())) break;
    const s = firstSeg(body, final);
    if (!s) break;
    if (/\.m3u8(\?|$)/i.test(s)) {
      const r = await get(s, 0, 200000);
      if (r.err) { seg = s; segCode = 'ERR:' + r.err; break; }
      body = r.body; final = r.final; code = r.code; hops += r.hops || 0;
      if (code !== 200) { seg = s; segCode = code; break; }
      continue;
    }
    seg = s;
    const r = await get(s, 0, 2048);
    segCode = r.err ? ('ERR:' + r.err) : r.code;
    break;
  }
  let verdict = 'DEAD';
  if (segCode === 200) verdict = 'OK';
  else if (segCode === null && code === 200 && !/^#EXTM3U/i.test(body.trim())) verdict = 'MAYBE(' + (body.trim().slice(0, 20).replace(/\s/g, ' ') || 'empty') + ')';
  return { verdict, hops, code, segCode, final, seg: seg || '', body: /^#EXTM3U/i.test(body.trim()) ? body.slice(0, 400) : '' };
}
async function mapLimit(arr, n, fn) {
  const out = new Array(arr.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < arr.length) { const k = i++; out[k] = await fn(arr[k], k); } }));
  return out;
}
(async () => {
  const mode = process.argv[2] || 'province';
  // 第二个参数为省份名（默认北京），第三为该省输出前缀
  const PROV = process.argv[3] || '北京';
  const TAG = process.argv[4] || 'bj';
  const outFile = path.join(__dirname, '_' + TAG + '_list.json');
  const srcFile = path.join(__dirname, '_' + TAG + '_src.json');
  const judgeFile = path.join(__dirname, '_' + TAG + '_judge.json');
  if (mode === 'province') {
    const pv = await ytGet('/channel/get_all_province');
    let list = [];
    try { list = JSON.parse(dec(pv.data)); } catch (e) { console.log('province decode fail', JSON.stringify(pv).slice(0, 200)); }
    const names = (list || []).map((x) => x.province || x.name || x.tvName || JSON.stringify(x));
    console.log('省份数', names.length, '含' + PROV + '?', names.some((n) => String(n).includes(PROV)), names.slice(0, 8).join('/'));
    const df = await ytGet('/channel/get_df_channel_by_province?province=' + encodeURIComponent(PROV));
    let chs = [];
    try { chs = JSON.parse(dec(df.data)); } catch (e) { console.log('df decode fail', JSON.stringify(df).slice(0, 200)); }
    console.log(PROV + '台数', chs.length, '字段', chs[0] ? Object.keys(chs[0]).join(',') : '-');
    fs.writeFileSync(outFile, JSON.stringify(chs, null, 1), 'utf8');
    for (const c of chs) console.log('  ', c.tvName || c.name, c.contentId || c.tvId);
  } else if (mode === 'ids') {
    const chs = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    const res = await mapLimit(chs, 4, async (c) => {
      const tvId = String(c.contentId || c.tvId);
      const r = await ytGet('/channel/get_channel_source?tvId=' + tvId);
      let srcs = [];
      try { srcs = (JSON.parse(dec(r.data)).sourceLabels || []).map((x) => x.source).filter(Boolean); } catch (e) {}
      return { name: c.tvName || c.name, tvId, srcs };
    });
    fs.writeFileSync(srcFile, JSON.stringify(res, null, 1), 'utf8');
    res.forEach((r) => console.log((r.name + '                ').slice(0, 18), r.tvId, '源' + r.srcs.length, r.srcs[0] ? r.srcs[0].slice(0, 90) : '-'));
  } else if (mode === 'judge') {
    const res = JSON.parse(fs.readFileSync(srcFile, 'utf8'));
    const flat = [];
    res.forEach((r) => r.srcs.forEach((s, i) => flat.push({ name: r.name, tvId: r.tvId, idx: i, url: s.split('@@')[0] })));
    const out = await mapLimit(flat, 5, async (f) => Object.assign(f, await judge(f.url)));
    fs.writeFileSync(judgeFile, JSON.stringify(out, null, 1), 'utf8');
    out.forEach((o) => console.log((o.verdict + '        ').slice(0, 9), (o.name + '                    ').slice(0, 20), '#' + o.idx, 'hops=' + (o.hops || 0), 'final=' + (o.code || o.note), 'seg=' + (o.segCode == null ? '' : o.segCode), (o.seg || o.url || '').replace(/^https?:\/\//, '').slice(0, 62)));
  }
})();

// 通过 TS 流的 SDT 表识别频道名
const http = require('http'), https = require('https');
const { URL } = require('url');

function get(url, timeout) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now(); let r;
    r = lib.request({ method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search, timeout: timeout || 15000,
      headers: { 'User-Agent': 'Mozilla/5.0', Connection: 'close' } }, (msg) => {
      if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location) {
        msg.resume(); get(new URL(msg.headers.location, x).href, timeout).then(resolve); return;
      }
      const c = []; let n = 0;
      msg.on('data', d => { n += d.length; c.push(d); });
      msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), size: n, ms: Date.now() - t0, finalUrl: url }));
    });
    r.on('error', e => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}
function segs(text, base) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, base).href; } catch (e) { u = t; }
    out.push(u);
  }
  return out;
}
function dec(buf) {
  try { return new TextDecoder('gb18030').decode(buf); } catch (e) { return buf.toString('utf8'); }
}
// 解析 TS 包，找 SDT (PID 0x11, table_id 0x42)
function parseSDT(ts) {
  const names = [];
  for (let off = 0; off + 188 <= ts.length; off += 188) {
    if (ts[off] !== 0x47) continue;
    const pid = ((ts[off + 1] & 0x1f) << 8) | ts[off + 2];
    if (pid !== 0x11) continue;
    const pusi = (ts[off + 1] & 0x40) !== 0;
    if (!pusi) continue;
    const afc = (ts[off + 3] >> 4) & 3;
    let p = off + 4;
    if (afc & 2) p += 1 + ts[off + 4];
    if (p >= off + 188) continue;
    const ptr = ts[p]; p += 1 + ptr;
    if (ts[p] !== 0x42) continue;
    const secLen = ((ts[p + 1] & 0x0f) << 8) | ts[p + 2];
    const sec = ts.slice(p, Math.min(ts.length, p + 3 + secLen));
    // 跳过 header: table_id(1) len(2) tsid(2) ver(1) sec(1) last(1) orig_net(2) reserved(1)
    let q = 11;
    while (q + 5 < sec.length) {
      // service loop
      const loopLen = ((sec[q + 3] & 0x0f) << 8) | sec[q + 4];
      const descStart = q + 5;
      const descEnd = Math.min(sec.length, descStart + loopLen);
      let d = descStart;
      while (d + 2 <= descEnd) {
        const tag = sec[d], dl = sec[d + 1];
        if (tag === 0x48 && d + 2 + dl <= descEnd) {
          const ds = sec.slice(d + 2, d + 2 + dl);
          const pl = ds[0];
          const provider = dec(ds.slice(1, 1 + pl));
          const sl = ds[1 + pl];
          const name = dec(ds.slice(2 + pl, 2 + pl + sl));
          if (name) names.push(name);
        }
        d += 2 + dl;
      }
      q = descEnd;
      if (sec[q] === 0xff) break;
    }
  }
  return names;
}
(async () => {
  const n = process.argv[2] || '1';
  const url = 'http://221.226.51.220:50081/newlive/live/hls/' + n + '/live.m3u8';
  const man = await get(url, 8000);
  if (man.status !== 200 || !man.body) { console.log('playlist 失败'); return; }
  const ss = segs(man.body.toString('utf8'), man.finalUrl);
  if (!ss.length) { console.log('无分片'); return; }
  const seg = await get(ss[ss.length - 1], 20000);
  if (seg.status !== 200 || !seg.body) { console.log('分片失败', seg.status); return; }
  const names = parseSDT(seg.body);
  console.log('hls/' + n + '  size=' + (seg.size / 1024).toFixed(0) + 'KB  SDT=' + JSON.stringify([...new Set(names)]));
})();

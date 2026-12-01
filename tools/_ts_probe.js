// 直接解析 TS 码流：编码类型 + 连续分片首帧 PTS，判断 hls.js bufferAppendError 的真因
// 用法: node tools/_ts_probe.js CCTV-1 [srcIdx=1]
const http = require('http');
const https = require('https');
const fs = require('fs');
const { URL } = require('url');

function g(u, redirects = 0) {
  return new Promise((resolve) => {
    let x; try { x = new URL(u); } catch (e) { return resolve({ err: 'badurl' }); }
    const mod = x.protocol === 'https:' ? https : http;
    const req = mod.get(x, { timeout: 20000, headers: { 'user-agent': 'Mozilla/5.0' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
        res.resume();
        return g(new URL(res.headers.location, x).href, redirects + 1).then(resolve);
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ct: res.headers['content-type'] }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ err: 'timeout' }); });
    req.on('error', (e) => resolve({ err: e.message }));
  });
}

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

const ST = { 0x1b: 'H.264', 0x24: 'HEVC/H.265', 0x0f: 'AAC', 0x03: 'MPEG-1 Audio', 0x04: 'MPEG-2 Audio', 0x81: 'AC-3', 0x87: 'E-AC-3', 0x02: 'MPEG-2 Video' };

function parseTs(buf) {
  const out = { packets: 0, scrambled: 0, pat: null, pmt: null, codecs: [], pts: {} };
  let pmtPid = null, videoPid = null, audioPid = null;
  for (let o = 0; o + 188 <= buf.length; o += 188) {
    if (buf[o] !== 0x47) continue;
    out.packets++;
    const pusi = (buf[o + 1] & 0x40) !== 0;
    const pid = ((buf[o + 1] & 0x1f) << 8) | buf[o + 2];
    const afc = (buf[o + 3] >> 4) & 0x03;
    const scrambling = (buf[o + 3] >> 6) & 0x03;
    if (scrambling) out.scrambled++;
    let p = o + 4;
    if (afc & 0x02) p += 1 + buf[p];
    if (!(afc & 0x01)) continue;
    if (pid === 0 && pusi) {
      const s = p + 1 + buf[p]; // pointer_field
      if (buf[s] === 0x00) {
        const len = ((buf[s + 1] & 0x0f) << 8) | buf[s + 2];
        for (let q = s + 8; q + 4 <= s + 3 + len - 4; q += 4) {
          const pn = (buf[q] << 8) | buf[q + 1];
          const pp = ((buf[q + 2] & 0x1f) << 8) | buf[q + 3];
          if (pn !== 0) { pmtPid = pp; out.pat = pp; break; }
        }
      }
    } else if (pid === pmtPid && pusi) {
      const s = p + 1 + buf[p];
      if (buf[s] === 0x02) {
        const len = ((buf[s + 1] & 0x0f) << 8) | buf[s + 2];
        const end = s + 3 + len - 4;
        let q = s + 12;
        while (q + 5 <= end) {
          const type = buf[q];
          const epid = ((buf[q + 1] & 0x1f) << 8) | buf[q + 2];
          const esl = ((buf[q + 3] & 0x0f) << 8) | buf[q + 4];
          out.codecs.push((ST[type] || ('0x' + type.toString(16))) + '@' + epid);
          if (type === 0x1b || type === 0x24 || type === 0x02) { if (videoPid === null) videoPid = epid; }
          else if (type === 0x0f || type === 0x03 || type === 0x04 || type === 0x81 || type === 0x87) { if (audioPid === null) audioPid = epid; }
          q += 5 + esl;
        }
        out.pmt = pmtPid;
      }
    } else if (pusi && pid !== 0 && pid !== pmtPid) {
      if (buf[p] === 0x00 && buf[p + 1] === 0x00 && buf[p + 2] === 0x01) {
        const flags = buf[p + 7];
        if (flags & 0x80) {
          const b = buf;
          const pts = ((b[p + 9] >> 1) & 0x07) * 1073741824 +
            ((b[p + 10] * 128 + (b[p + 11] >> 1)) * 32768) +
            ((b[p + 12] * 128 + (b[p + 13] >> 1)));
          const key = pid === videoPid ? 'video' : (pid === audioPid ? 'audio' : 'pid' + pid);
          if (!(key in out.pts)) out.pts[key] = +(pts / 90000).toFixed(3);
        }
      }
    }
  }
  return out;
}

(async () => {
  const name = (process.argv[2] || 'CCTV-1').toUpperCase();
  const si = Math.max(0, (+process.argv[3] || 1) - 1);
  const urls = channelUrls(name);
  const src = urls[si];
  if (!src) { console.log('无此源'); return; }
  const direct = process.argv[4] === 'direct';
  const PX = (u) => direct ? u : ('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u));
  const pl = await g(src);
  if (pl.err || pl.status !== 200) { console.log('播放列表失败 ' + (pl.err || pl.status)); return; }
  const text = pl.body.toString('utf8');
  const base = (pl.url || src).replace(/[^/]*$/, '');
  const segs = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t[0] === '#') continue;
    try { segs.push(new URL(t, base).href); } catch (e) {}
  }
  console.log(name + ' 源#' + (si + 1) + '  分片 ' + segs.length + ' 条  列表基址 ' + base);
  const pick = segs.slice(-4);
  let prevPts = null;
  for (let i = 0; i < pick.length; i++) {
    const r = await g(direct ? pick[i] : PX(pick[i]));
    if (r.err || r.status !== 200) { console.log('  seg' + (i + 1) + ' 失败 ' + (r.err || r.status)); continue; }
    const b = r.body;
    const isTs = b[0] === 0x47;
    const info = isTs ? parseTs(b) : null;
    if (!isTs) { console.log('  seg' + (i + 1) + ' 非TS ' + b.length + 'B 首字节=' + b[0]); continue; }
    const codecStr = [...new Set(info.codecs.map((c) => c.split('@')[0]))].join('+') || '?(无PMT)';
    const vp = info.pts.video;
    let jump = '';
    if (vp !== undefined && prevPts !== null) {
      const d = +(vp - prevPts).toFixed(3);
      jump = '  ΔPTS=' + d + (d <= 0 ? ' ❌回退/重复' : '');
    }
    if (vp !== undefined) prevPts = vp;
    console.log('  seg' + (i + 1) + ' ' + (b.length / 1024).toFixed(0) + 'KB  编码=' + codecStr +
      '  视频PTS=' + (vp === undefined ? '?' : vp) + jump +
      (info.scrambled ? '  加密包=' + info.scrambled : '') +
      '  PAT/PMT=' + info.pat + '/' + info.pmt);
  }
})();

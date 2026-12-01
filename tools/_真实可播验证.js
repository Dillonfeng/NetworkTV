// 真正的"能播"验证：playlist -> segment -> TS PMT codec + 音轨
const http = require('http');

const PROXY = 'http://127.0.0.1:8321/proxy?u=';

function fetchBuf(url, maxBytes, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs || 10000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(fetchBuf(new URL(res.headers.location, url).toString(), maxBytes, timeoutMs));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const parts = []; let len = 0;
      res.on('data', (c) => {
        parts.push(c); len += c.length;
        if (maxBytes && len >= maxBytes) { res.destroy(); resolve(Buffer.concat(parts).slice(0, maxBytes)); }
      });
      res.on('end', () => resolve(Buffer.concat(parts)));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

// 解析 TS PMT，返回 {video: codec, audio: [codecs], pids}
const VIDEO_TYPES = { 0x01: 'MPEG1', 0x02: 'MPEG2', 0x10: 'MPEG4', 0x1b: 'H.264', 0x24: 'H.265', 0x42: 'AVS', 0xea: 'VC1' };
const AUDIO_TYPES = { 0x03: 'MP3', 0x04: 'MP3', 0x0f: 'AAC', 0x11: 'AAC-LATM', 0x81: 'AC3', 0x87: 'EAC3', 0x06: 'AAC/private' };

function parseTs(buf) {
  // 同步到 0x47 边界
  let off = -1;
  for (let i = 0; i < Math.min(buf.length - 188, 376); i++) {
    if (buf[i] === 0x47 && buf[i + 188] === 0x47) { off = i; break; }
  }
  if (off < 0) return { error: 'no TS sync' };
  let pmtPid = -1, patDone = false;
  const streams = [];
  for (let p = off; p + 188 <= buf.length && p < off + 188 * 400; p += 188) {
    if (buf[p] !== 0x47) continue;
    const pid = ((buf[p + 1] & 0x1f) << 8) | buf[p + 2];
    const pusi = (buf[p + 1] & 0x40) !== 0;
    const afc = (buf[p + 3] >> 4) & 3;
    let pos = p + 4;
    if (afc === 2 || afc === 3) { pos += 1 + buf[pos]; }
    if (afc === 2 || pos >= p + 188) continue;
    if (pid === 0 && pusi && !patDone) { // PAT
      let ptr = buf[pos]; pos += 1 + ptr;
      const sectionLen = ((buf[pos + 1] & 0x0f) << 8) | buf[pos + 2];
      const end = pos + 3 + sectionLen - 4;
      for (let q = pos + 8; q + 4 <= end; q += 4) {
        const prog = (buf[q] << 8) | buf[q + 1];
        const pp = ((buf[q + 2] & 0x1f) << 8) | buf[q + 3];
        if (prog !== 0) { pmtPid = pp; patDone = true; break; }
      }
    } else if (pid === pmtPid && pusi && pmtPid > 0) { // PMT
      let ptr = buf[pos]; pos += 1 + ptr;
      const sectionLen = ((buf[pos + 1] & 0x0f) << 8) | buf[pos + 2];
      const end = pos + 3 + sectionLen - 4;
      const progInfoLen = ((buf[pos + 10] & 0x0f) << 8) | buf[pos + 11];
      let q = pos + 12 + progInfoLen;
      while (q + 5 <= end) {
        const st = buf[q];
        const spid = ((buf[q + 1] & 0x1f) << 8) | buf[q + 2];
        const esInfoLen = ((buf[q + 3] & 0x0f) << 8) | buf[q + 4];
        streams.push({ type: st, pid: spid });
        q += 5 + esInfoLen;
      }
      break;
    }
  }
  const res = { video: null, audio: [], raw: streams };
  for (const s of streams) {
    if (VIDEO_TYPES[s.type] && !res.video) res.video = VIDEO_TYPES[s.type];
    if (AUDIO_TYPES[s.type]) res.audio.push(AUDIO_TYPES[s.type]);
  }
  if (pmtPid < 0) res.error = 'no PMT found';
  return res;
}

async function testChannel(name, rawUrl) {
  const out = { name, url: rawUrl };
  try {
    // 1. playlist 走代理
    const plUrl = PROXY + encodeURIComponent(rawUrl);
    const plBuf = await fetchBuf(plUrl, 65536, 12000);
    const plText = plBuf.toString('utf-8');
    if (!plText.includes('#EXTM3U')) { out.verdict = 'FAIL: playlist not m3u8'; return out; }
    // 2. 找第一个 segment（代理形式的 /proxy?u=...）
    const lines = plText.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    // 若是 variant playlist，先取一个子 playlist
    let segLine = lines.find(l => !l.startsWith('#') && /\.ts(\?|$)/.test(l));
    if (!segLine) {
      const sub = lines.find(l => !l.startsWith('#') && /\.m3u8(\?|$)/.test(l));
      if (sub) {
        const subUrl = sub.startsWith('/') ? 'http://127.0.0.1:8321' + sub : sub;
        const subBuf = await fetchBuf(subUrl, 65536, 12000);
        const subText = subBuf.toString('utf-8');
        segLine = subText.split(/\r?\n/).map(s => s.trim()).find(l => !l.startsWith('#') && /\.ts(\?|$)/.test(l));
      }
    }
    if (!segLine) { out.verdict = 'FAIL: no segment in playlist'; return out; }
    // 3. segment 走代理拉数据
    const segUrl = segLine.startsWith('/') ? 'http://127.0.0.1:8321' + segLine : segLine;
    const segBuf = await fetchBuf(segUrl, 188 * 400, 15000);
    out.segBytes = segBuf.length;
    if (segBuf.length < 188 * 4) { out.verdict = 'FAIL: segment too small (' + segBuf.length + 'B)'; return out; }
    // 4. 解析 codec
    const ts = parseTs(segBuf);
    out.video = ts.video; out.audio = ts.audio; out.rawStreams = ts.raw;
    if (ts.error) { out.verdict = 'FAIL: ' + ts.error; return out; }
    if (!ts.video) { out.verdict = 'FAIL: no video track'; return out; }
    if (!ts.audio || ts.audio.length === 0) { out.verdict = 'NO-AUDIO (video=' + ts.video + ')'; return out; }
    out.verdict = 'OK video=' + ts.video + ' audio=' + ts.audio.join('/');
    return out;
  } catch (e) {
    out.verdict = 'FAIL: ' + e.message;
    return out;
  }
}

const targets = [
  ['CCTV-1', 'http://173.208.212.130:8181/720p/cctv1.m3u8'],
  ['CCTV-2', 'http://173.208.212.130:8181/720p/cctv2.m3u8'],
  ['CCTV-3', 'http://173.208.212.130:8181/720p/cctv3.m3u8'],
  ['CCTV-13', 'http://173.208.212.130:8181/720p/cctv13.m3u8'],
  ['CCTV-17', 'http://173.208.212.130:8181/720p/cctv17.m3u8'],
  ['CCTV+1(已有)', 'https://cd-live-stream.news.cctvplus.com/live/smil:CHANNEL1.smil/playlist.m3u8'],
];

(async () => {
  for (const [n, u] of targets) {
    const r = await testChannel(n, u);
    console.log(r.name.padEnd(14), '=>', r.verdict, r.segBytes ? ('seg=' + r.segBytes + 'B') : '');
  }
})();

// 验证阿里 CDN 分片里真的有 H.264 视频 + 音频（ffmpeg 解析）
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http'), https = require('https');
const { spawn } = require('child_process');
const { URL } = require('url');

const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');

function get(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    const x = new URL(url);
    const lib = x.protocol === 'https:' ? https : http;
    const r = lib.request({
      method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
      timeout: timeout || 15000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
    }, (msg) => {
      if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
        msg.resume(); get(new URL(msg.headers.location, x).href, maxRedir - 1, timeout).then(resolve); return;
      }
      const c = [];
      msg.on('data', d => c.push(d));
      msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), finalUrl: url }));
    });
    r.on('error', e => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}

function parseSegs(text, baseUrl) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, baseUrl).href; } catch (e) { u = t; }
    out.push(u);
  }
  return out;
}

function ffprobe(file) {
  return new Promise((resolve) => {
    const p = spawn(FF, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', d => err += d);
    p.on('exit', () => resolve(err));
  });
}

(async () => {
  const chs = process.argv.slice(2);
  const list = chs.length ? chs : ['cctv3', 'cctv1'];
  for (const ch of list) {
    const man = await get('https://piccpndali.v.myalicdn.com/audio/' + ch + '_2.m3u8', 4, 10000);
    if (man.error || !man.body) { console.log('❌ ' + ch + ' playlist ' + (man.error || man.status)); continue; }
    let segs = parseSegs(man.body.toString('utf8'), man.finalUrl);
    if (!segs.length) { console.log('❌ ' + ch + ' noseg'); continue; }
    const seg = segs[segs.length - 1];
    const r = await get(seg, 2, 20000);
    if (r.error || r.status !== 200 || !r.body || r.body.length < 2048) { console.log('❌ ' + ch + ' seg ' + (r.error || r.status)); continue; }
    const tmp = path.join(os.tmpdir(), 'chk_' + ch + '.ts');
    fs.writeFileSync(tmp, r.body);
    const info = await ffprobe(tmp);
    const hasVideo = /Stream #\d+:\d+.*Video:/.test(info);
    const hasAudio = /Stream #\d+:\d+.*Audio:/.test(info);
    const codec = (info.match(/Video: ([a-z0-9]+)/i) || [])[1] || '?';
    const res = (info.match(/,\s*(\d{2,4}x\d{2,4})/) || [])[1] || '?';
    console.log((hasVideo && hasAudio ? '✅' : '⚠️ ') + ' ' + ch + '  video=' + hasVideo + '(' + codec + ' ' + res + ')  audio=' + hasAudio + '  size=' + (r.body.length / 1024).toFixed(0) + 'KB');
    if (!hasVideo || !hasAudio) console.log(info.split('\n').filter(l => /Stream|Duration|Input/.test(l)).join('\n'));
    try { fs.unlinkSync(tmp); } catch (e) {}
  }
})();

// 测 CCTV-3 分片码率 vs 实际下载吞吐（判断能否 1x 实时）
const http = require('http'), https = require('https');
const { URL } = require('url');

function req(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    const x = new URL(url);
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    const r = lib.request({
      method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
      timeout: timeout || 15000,
      headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
    }, (msg) => {
      if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
        const next = new URL(msg.headers.location, x).href;
        msg.resume();
        req(next, maxRedir - 1, timeout).then(resolve);
        return;
      }
      const c = [];
      let firstByteAt = null;
      msg.on('data', (d) => { if (!firstByteAt) firstByteAt = Date.now(); c.push(d); });
      msg.on('end', () => resolve({
        status: msg.statusCode, body: Buffer.concat(c), finalUrl: url,
        ttfb: firstByteAt ? firstByteAt - t0 : -1, total: Date.now() - t0
      }));
    });
    r.on('error', (e) => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}

(async () => {
  const ids = process.argv[2] ? [process.argv[2]] : ['cctv3', 'cctv1'];
  for (const id of ids) {
    console.log('\n########## ' + id + ' ##########');
    const man = await req('http://173.208.212.130:8181/720p/' + id + '.m3u8', 4, 8000);
    if (man.error || !man.body || !man.body.includes('#EXTM3U')) {
      console.log('playlist fail: ' + (man.error || man.status));
      continue;
    }
    const lines = man.body.toString('utf8').split(/\r?\n/);
    let targetDur = 0;
    const segs = [];
    let dur = 0;
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('#EXT-X-TARGETDURATION:')) targetDur = parseFloat(t.split(':')[1]);
      if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
      if (!t || t.startsWith('#')) continue;
      let u; try { u = new URL(t, man.finalUrl).href; } catch (e) { u = t; }
      segs.push({ u, dur });
      dur = 0;
    }
    console.log('分片数=' + segs.length + ' TARGETDURATION=' + targetDur + 's');
    console.log('前3片: ' + segs.slice(0, 3).map(s => s.dur + 's').join(', '));

    // 顺序下载前 6 片，记录大小/耗时
    let totalBytes = 0, totalDur = 0, totalMs = 0;
    const n = Math.min(6, segs.length);
    for (let i = 0; i < n; i++) {
      const s = await req(segs[i].u, 4, 20000);
      if (s.error || s.status !== 200) { console.log('  seg' + i + ' FAIL ' + (s.error || s.status)); continue; }
      const kbps = s.total > 0 ? Math.round(s.body.length * 8 / s.total) : 0;
      const realtime = s.dur > 0 ? ((s.dur * 1000) / s.total).toFixed(2) : '?';
      console.log('  seg' + i + ' ' + (s.body.length / 1024).toFixed(0) + 'KB  ' + s.total + 'ms (ttfb ' + s.ttfb + 'ms)  dur=' + s.dur + 's  速度=' + kbps + 'kbps  实时倍数=' + realtime + 'x');
      totalBytes += s.body.length; totalDur += s.dur; totalMs += s.total;
    }
    if (totalMs > 0) {
      const avgKbps = Math.round(totalBytes * 8 / totalMs);
      const needKbps = Math.round(totalBytes * 8 / (totalDur * 1000));
      console.log('  ==> 平均码率(内容)=' + needKbps + 'kbps   实测下载吞吐=' + avgKbps + 'kbps   余量=' + (avgKbps / Math.max(1, needKbps)).toFixed(2) + 'x');
    }
  }
})();

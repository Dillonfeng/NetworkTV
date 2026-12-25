// 抓北京 IPTV 公开源表，过滤私网地址，找区县台
const https = require('https');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const DIST = ['东城', '西城', '朝阳', '海淀', '丰台', '石景山', '通州', '昌平', '大兴', '顺义', '房山', '门头沟', '平谷', '怀柔', '密云', '延庆'];
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = https.get(u, { headers: { 'User-Agent': UA }, timeout: 15000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 4) {
          r.resume(); const nx = r.headers.location.startsWith('http') ? r.headers.location : ('https://m3u.ibert.me' + r.headers.location);
          return get(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 900000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
function isPrivate(host) {
  return /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host) || host === 'localhost';
}
(async () => {
  const lists = [
    ['联通', 'https://m3u.ibert.me/list/q_bj_iptv_unicom.list'],
    ['移动', 'https://m3u.ibert.me/list/q_bj_iptv_mobile.list'],
    ['电信', 'https://m3u.ibert.me/list/q_bj_iptv_telecom.list']
  ];
  for (const [carrier, u] of lists) {
    const r = await get(u);
    if (r.err) { console.log(carrier, 'ERR', r.err); continue; }
    const b = r.body || '';
    const rows = b.split('\n').filter((l) => l.includes('|') && /\d+\s*\|/.test(l));
    console.log('==', carrier, 'HTTP', r.code, 'bytes', b.length, '表格行', rows.length);
    const rows2 = b.split(/\r?\n/).filter((l) => /^\|\s*\d+\s*\|/.test(l));
    const distRows = rows2.filter((l) => DIST.some((n) => l.includes(n)));
    console.log('  含区县的行:', distRows.length);
    distRows.slice(0, 20).forEach((l) => console.log('   ', l.trim().slice(0, 150)));
    // 统计地址是否私网
    let priv = 0, pub = 0, pubs = [];
    rows2.forEach((l) => {
      const m = l.match(/(https?:\/\/[^\s|]+)/);
      if (!m) return;
      try {
        const h = new URL(m[1]).hostname;
        if (isPrivate(h)) priv++; else { pub++; if (pubs.length < 5) pubs.push(l.trim().slice(0, 130)); }
      } catch (e) {}
    });
    console.log('  私网地址', priv, '公网地址', pub);
    pubs.forEach((l) => console.log('     PUB', l));
  }
})();

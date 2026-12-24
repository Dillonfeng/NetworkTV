// 从 btime 电视页抽取 pid + 频道名配对
const https = require('https');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
https.get('https://www.btime.com/btv/btvsy_index', { headers: { 'User-Agent': UA }, timeout: 15000 }, (r) => {
  let d = ''; r.setEncoding('utf8'); r.on('data', (c) => { if (d.length < 900000) d += c; });
  r.on('end', () => {
    // 找形如 {"...":"...","title":"xx","pid":"xx"} 的片段
    const pairs = [];
    const re = /\{[^{}]{0,400}?"pid":"([\w\-]{6,40})"[^{}]{0,400}?\}/g;
    let m;
    while ((m = re.exec(d))) {
      const seg = m[0];
      const pid = m[1];
      const t = (seg.match(/"title":"([^"]{1,40})"/) || [])[1] || (seg.match(/"name":"([^"]{1,40})"/) || [])[1] || '';
      if (t) pairs.push({ pid, t });
    }
    const uniq = [];
    const seen = new Set();
    pairs.forEach((p) => { const k = p.pid; if (!seen.has(k)) { seen.add(k); uniq.push(p); } });
    console.log('pid 数', uniq.length);
    uniq.slice(0, 60).forEach((p) => console.log('  ', p.pid, p.t));
    const DIST = ['东城', '西城', '朝阳', '海淀', '丰台', '石景山', '通州', '昌平', '大兴', '顺义', '房山', '门头沟', '平谷', '怀柔', '密云', '延庆'];
    const d2 = uniq.filter((p) => DIST.some((n) => p.t.includes(n)));
    console.log('=== 含区名的频道 ===');
    d2.forEach((p) => console.log('  *', p.pid, p.t));
  });
}).on('error', (e) => console.log('ERR', e.message));

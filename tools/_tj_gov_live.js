// 核对含"直播/电视"字样的 6 个区政府门户，看是否真有流入口
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const SITES = [['河西', 'www.tjhx.gov.cn'], ['河北区', 'www.tjhb.gov.cn'], ['东丽', 'www.tjdl.gov.cn'], ['宝坻', 'www.tjbd.gov.cn'], ['宁河', 'www.tjnh.gov.cn'], ['蓟州', 'www.tjjz.gov.cn']];
function fetch(u) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        const chunks = []; r.on('data', (c) => { if (chunks.length < 900) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [name, host] of SITES) {
    const r = await fetch('http://' + host + '/');
    if (r.err) { console.log(name, r.err); continue; }
    const b = r.buf.toString('utf8');
    const txt = b.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, '\n').split('\n').map((x) => x.trim()).filter((x) => x.length > 1);
    const hits = txt.filter((x) => /直播|电视台|手机台|电视直播/.test(x));
    console.log('==', name, host, '命中行', hits.length);
    hits.slice(0, 3).forEach((h) => console.log('   ', h.slice(0, 110)));
  }
})();

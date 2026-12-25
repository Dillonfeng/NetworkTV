// 北京时间 btime：电视频道列表接口 + 找区县频道
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, headers, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: Object.assign({ 'User-Agent': UA, 'Referer': 'https://www.btime.com/' }, headers || {}), timeout: 15000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, headers, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 900000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const pages = [
    'https://www.btime.com/btv/btvsy_index',
    'https://www.btime.com/btv'
  ];
  const DIST = ['东城', '西城', '朝阳', '海淀', '丰台', '石景山', '通州', '昌平', '大兴', '顺义', '房山', '门头沟', '平谷', '怀柔', '密云', '延庆'];
  for (const p of pages) {
    const r = await get(p);
    if (r.err) { console.log(p, 'ERR', r.err); continue; }
    const b = r.body || '';
    console.log('==', p, 'HTTP', r.code, 'bytes', b.length, 'title', (b.match(/<title>([^<]*)/) || [])[1]);
    // 区名命中
    const hit = DIST.filter((n) => b.includes(n));
    console.log('  区名命中:', hit.join(',') || '无');
    // 频道相关字段
    const ch = b.match(/"?(?:channelId|channel_id|pid|tvId)"?\s*:\s*"?[\w\-]{2,30}/g) || [];
    console.log('  频道字段样本:', [...new Set(ch)].slice(0, 8).join(' | '));
    const api = b.match(/https?:\/\/[^"'\s\\]{0,80}(?:api|channel|live)[^"'\s\\]{0,60}/gi) || [];
    console.log('  API 线索:', [...new Set(api)].slice(0, 8).join('\n     ').slice(0, 400));
    // btv-play 地址
    const play = b.match(/btv-play[^"'\s\\]{0,100}/g) || [];
    console.log('  btv-play:', [...new Set(play)].slice(0, 5).join(' | '));
  }
})();

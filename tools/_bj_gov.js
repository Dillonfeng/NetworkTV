// 北京市各区县政府门户首页抓取，找“直播/电视/融媒/m3u8”线索
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const SITES = [
  ['东城', 'www.bjdch.gov.cn'], ['西城', 'www.bjxch.gov.cn'], ['朝阳', 'www.bjchy.gov.cn'],
  ['海淀', 'www.bjhd.gov.cn'], ['丰台', 'www.bjft.gov.cn'], ['石景山', 'www.bjsjs.gov.cn'],
  ['通州', 'www.bjtzh.gov.cn'], ['昌平', 'www.bjchp.gov.cn'], ['大兴', 'www.bjdx.gov.cn'],
  ['顺义', 'www.bjshy.gov.cn'], ['房山', 'www.bjfsh.gov.cn'], ['门头沟', 'www.bjmtg.gov.cn'],
  ['平谷', 'www.bjpg.gov.cn'], ['怀柔', 'www.bjhr.gov.cn'], ['密云', 'www.bjmy.gov.cn'],
  ['延庆', 'www.bjyq.gov.cn']
];
function fetch(u, timeout, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' }, timeout: timeout || 12000, rejectUnauthorized: false }, (r) => {
        const code = r.statusCode;
        if ([301, 302, 303, 307, 308].includes(code) && r.headers.location && depth < 4) {
          r.resume();
          let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc', code }); }
          return fetch(nx, timeout, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 500000) d += c; });
        r.on('end', () => fin({ code, final: u, body: d, ct: r.headers['content-type'] || '' }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [name, host] of SITES) {
    const r = await fetch('http://' + host + '/');
    if (r.err) { console.log((name + '    ').slice(0, 9), 'ERR', r.err); continue; }
    const b = r.body || '';
    const hits = [];
    const re = /(m3u8|\.flv|rmzx|rm\.com|直播|电视)[^"'<>]{0,40}/gi;
    let m; const seen = new Set();
    while ((m = re.exec(b)) && hits.length < 6) {
      const s = m[0].slice(0, 60);
      if (!seen.has(s)) { seen.add(s); hits.push(s); }
    }
    const links = [];
    const lre = /<a[^>]+href="([^"]+)"[^>]*>([^<]{0,30})<\/a>/gi;
    while ((m = lre.exec(b)) && links.length < 60) {
      if (/直播|电视|融媒|视频/.test(m[2]) || /live|tv/i.test(m[1])) links.push(m[2].trim() + ' -> ' + m[1]);
    }
    console.log((name + '    ').slice(0, 9), 'HTTP', r.code, 'bytes', (b.length + '').padEnd(7), 'hits:', hits.join(' | ').slice(0, 150));
    if (links.length) console.log('     links:', links.slice(0, 6).join(' ;; '));
  }
})();

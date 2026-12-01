// 打印源播放列表的 EXTINF 时长，找异常值
const http = require('http'), https = require('https'), fs = require('fs');
const { URL } = require('url');
function g(u, n = 0) {
  return new Promise((res) => {
    const x = new URL(u);
    (x.protocol === 'https:' ? https : http).get(x, { headers: { 'user-agent': 'Mozilla/5.0' }, timeout: 15000 }, (r) => {
      if ([301, 302, 307, 308].includes(r.statusCode) && r.headers.location && n < 5) { r.resume(); return g(new URL(r.headers.location, x).href, n + 1).then(res); }
      let b = ''; r.setEncoding('utf8'); r.on('data', (d) => b += d); r.on('end', () => res({ url: x.href, text: b }));
    }).on('error', () => res({ url: u, text: '' }));
  });
}
(async () => {
  const name = process.argv[2] || 'CCTV-13';
  const srcIdx = (+process.argv[3] || 1) - 1;
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  let raw = '';
  for (let i = 0; i < lines.length; i++) if (lines[i].trim() === '"' + name + '",') { raw = lines[i + 5].trim(); break; }
  const urls = raw.slice(1, raw.endsWith('",') ? -2 : -1).split('|').filter((x) => /^https?:/.test(x));
  const r = await g(urls[srcIdx]);
  console.log('最终列表: ' + r.url);
  const out = r.text.split(/\r?\n/).filter((l) => /EXTINF|DISCONTINUITY|MEDIA-SEQUENCE|TARGETDURATION/.test(l));
  console.log(out.join('\n'));
})();

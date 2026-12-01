const http = require('http');
function get(url) {
  return new Promise(res => {
    const req = http.get(url, { timeout: 4000 }, r => {
      let body = '';
      r.on('data', d => { body += d; });
      r.on('end', () => res({ status: r.statusCode, body }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
const hosts = [
  ['183.237.95.108',9901],
  ['218.13.138.139',59901],
  ['120.198.84.146',9901],
  ['183.239.248.218',8181],
  ['120.196.235.42',9901],
];
async function probe(h, p, n) {
  const pid = String(n).padStart(4,'0');
  const u = `http://${h}:${p}/tsfile/live/${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
  const r = await get(u);
  const seg = r.body ? r.body.split(/\r?\n/).find(l=>l&&!l.startsWith('#')) : null;
  if (r.status===200 && seg) return `${h}:${p}\t${pid}\tseg=${seg.slice(0,40)}`;
  return null;
}
(async () => {
  for (const [h,p] of hosts) {
    const batch = 10;
    for (let i=1000; i<=1120; i+=batch) {
      const jobs=[];
      for (let j=i; j<i+batch && j<=1120; j++) jobs.push(probe(h,p,j).then(x=>x));
      const rs = await Promise.all(jobs);
      rs.filter(Boolean).forEach(x=>console.log(x));
    }
  }
})();

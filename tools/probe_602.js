const net = require('net');
const dns = require('dns');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function lookupV4(host) { return new Promise(r => dns.lookup(host, { all: true }, (e, a) => r(e ? [] : a.filter(x => x.family === 4).map(x => x.address)))); }
function rawGet(url) {
  return new Promise(async res => {
    const u = new URL(url); const ips = await lookupV4(u.hostname); const ip = ips[0];
    if (!ip) return res({ error: 'no v4' });
    const port = u.port || 80;
    const req = `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.hostname}${u.port ? ':' + u.port : ''}\r\nUser-Agent: ${UA}\r\nAccept: */*\r\nConnection: close\r\n\r\n`;
    const sock = net.connect(port, ip, () => sock.write(req));
    let buf = Buffer.alloc(0);
    sock.on('data', d => { buf = Buffer.concat([buf, d]); if (buf.length > 4000) sock.destroy(); });
    sock.on('close', () => {
      const text = buf.toString('utf8');
      const m = text.match(/^HTTP\/1\.[01] (\d+)[^\r]*\r\n([\s\S]*?)\r\n\r\n/);
      let head = {}, body = text;
      if (m) { head = Object.fromEntries(m[2].split('\r\n').map(x => { const i = x.indexOf(':'); return i > 0 ? [x.slice(0, i).toLowerCase(), x.slice(i + 1).trim()] : []; })); body = text.slice(m[0].length); }
      res({ status: m ? m[1] : 'PARSE_FAIL', loc: head.location, body: body.slice(0, 120) });
    });
    sock.on('error', e => res({ error: e.message }));
    sock.setTimeout(6000, () => { sock.destroy(); res({ error: 'timeout' }); });
  });
}
async function hop3(short) {
  const r1 = await rawGet(short);
  if (!r1.loc) return { h1: r1.status };
  const r2 = await rawGet(r1.loc);
  if (!r2.loc) return { h1: r1.status, h2: r2.status, h3: '-' };
  const r3 = await rawGet(r2.loc);
  return { h1: r1.status, h2: r2.status, h3: r3.status, h3body: JSON.stringify(r3.body.slice(0, 80)) };
}
(async () => {
  const chans = [['CCTV1', 'http://8.137.121.66:20241/608807420'], ['CCTV2', 'http://8.137.121.66:20241/631780532'], ['CCTV4', 'http://8.137.121.66:20241/631780421']];
  for (let round = 1; round <= 3; round++) {
    console.log(`\n-- round ${round} --`);
    for (const [n, u] of chans) {
      const r = await hop3(u);
      console.log(`${n}: h1=${r.h1} h2=${r.h2} h3=${r.h3} ${r.h3body || r.error || ''}`);
    }
    await new Promise(x => setTimeout(x, 1500));
  }
})();

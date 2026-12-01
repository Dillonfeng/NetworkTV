const net = require('net');
const dns = require('dns');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function lookupV4(host) {
  return new Promise(r => dns.lookup(host, { all: true }, (e, a) => r(e ? [] : a.filter(x => x.family === 4).map(x => x.address))));
}
function rawGet(url) {
  return new Promise(async res => {
    const u = new URL(url);
    const ips = await lookupV4(u.hostname);
    const ip = ips[0];
    if (!ip) return res({ error: 'no v4' });
    const port = u.port || 80;
    const req = `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.hostname}${u.port ? ':' + u.port : ''}\r\nUser-Agent: ${UA}\r\nAccept: */*\r\nConnection: close\r\n\r\n`;
    const sock = net.connect(port, ip, () => sock.write(req));
    let buf = Buffer.alloc(0);
    sock.on('data', d => { buf = Buffer.concat([buf, d]); if (buf.length > 8000) sock.destroy(); });
    sock.on('close', () => {
      const text = buf.toString('utf8');
      const m = text.match(/^HTTP\/1\.[01] (\d+)[^\r]*\r\n([\s\S]*?)\r\n\r\n/);
      let head = {}, body = text;
      if (m) { head = Object.fromEntries(m[2].split('\r\n').map(x => { const i = x.indexOf(':'); return i > 0 ? [x.slice(0, i).toLowerCase(), x.slice(i + 1).trim()] : []; })); body = text.slice(m[0].length); }
      res({ ip, port, status: m ? m[1] : 'PARSE_FAIL', loc: head.location, type: head['content-type'], body });
    });
    sock.on('error', e => res({ error: e.message }));
    sock.setTimeout(6000, () => { sock.destroy(); res({ error: 'timeout' }); });
  });
}
function resolve(base, ref) { return new URL(ref, base).href; }
(async () => {
  const chans = [['CCTV1', 'http://8.137.121.66:20241/608807420'], ['CCTV2', 'http://8.137.121.66:20241/631780532'], ['CCTV4', 'http://8.137.121.66:20241/631780421']];
  for (const [n, u] of chans) {
    console.log(`\n=== ${n} ===`);
    let cur = u, final = null;
    for (let hop = 1; hop <= 4; hop++) {
      const r = await rawGet(cur);
      const lines = r.body ? r.body.split(/\r?\n/).filter(Boolean) : [];
      const segLines = lines.filter(x => x && !x.startsWith('#'));
      console.log(`hop${hop} status=${r.status} type=${r.type || '-'} ip=${r.ip} bodyLines=${lines.length} refs=${segLines.length}`);
      if (r.loc) { cur = r.loc; continue; }
      if (segLines.length) { final = resolve(cur, segLines[0]); console.log(`  firstRef=${segLines[0].slice(0, 100)}`); break; }
      console.log(`  body=${JSON.stringify(r.body.slice(0, 180))}`);
      break;
    }
    if (final) {
      const r4 = await rawGet(final);
      const l4 = r4.body ? r4.body.split(/\r?\n/).filter(Boolean) : [];
      const segs = l4.filter(x => x && !x.startsWith('#'));
      console.log(`segList status=${r4.status} refs=${segs.length} first=${segs[0] ? segs[0].slice(0, 90) : '-'}`);
      if (segs[0]) {
        const segUrl = resolve(final, segs[0]);
        const r5 = await rawGet(segUrl);
        console.log(`seg0 status=${r5.status} bytes=${Buffer.byteLength(r5.body)} type=${r5.type || '-'}`);
      }
    }
  }
})();

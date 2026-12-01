const http = require('http');
const { execSync } = require('child_process');
function getJson(port) { return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const name = process.argv[2], secs = parseInt(process.argv[3] || '45', 10);
  const pages = await getJson('9230');
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, timeout: 60000 }); return r.result && r.result.result ? r.result.result.value : null; };
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  await ev(`play(${idx})`);
  const peak = {};
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    await sleep(1000);
    let out = '';
    try { out = execSync('powershell -NoProfile -Command "Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue | Where-Object { $_.RemoteAddress -notlike \'127.*\' -and $_.RemoteAddress -ne \'::1\' } | Group-Object RemoteAddress | ForEach-Object { $_.Name + \' \' + $_.Count }"', { encoding: 'utf8' }); } catch (e) { }
    out.split(/\r?\n/).filter(Boolean).forEach(l => {
      const m = l.trim().split(/\s+/); const a = m[0], n = parseInt(m[1], 10);
      if (!peak[a] || peak[a] < n) peak[a] = n;
    });
  }
  const top = Object.entries(peak).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log(JSON.stringify({ channel: name, peakPerRemote: top }, null, 1));
  ws.close();
})();

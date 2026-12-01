const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '9229';
function getJson() { return new Promise(res => http.get('http://127.0.0.1:' + PORT + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
(async () => {
  const pages = await getJson();
  const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
  let id = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  await new Promise(r => ws.onopen = r);
  function send(method, params) {
    return new Promise((resolve, reject) => { const i = ++id; const t = setTimeout(() => { delete pending[i]; reject(new Error('cdp timeout')); }, 25000); pending[i] = m => { clearTimeout(t); resolve(m); }; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  }
  await send('Runtime.enable');
  const raw = (await send('Runtime.evaluate', { expression: 'JSON.stringify(CH.map((c,i)=>({i,name:c[0],host:(c[5].match(/https?:\\/\\/([^/]+)/)||[])[1],tr:needTranscode(c[5])})))', returnByValue: true })).result.result.value;
  const list = JSON.parse(raw);
  console.log('total=' + list.length);
  const pick = [];
  for (let k = 0; k < 12; k++) pick.push(list[Math.floor(k * list.length / 12)]);
  const expr = `(()=>{const v=video,h=hls,bc=h&&h.bufferController;const t=bc&&bc.tracks||{};return JSON.stringify({w:v.videoWidth,au:t.audio?'y':'n'})})()`;
  for (const c of pick) {
    await send('Runtime.evaluate', { expression: `play(${c.i})`, returnByValue: true });
    let ok = false;
    for (let el = 0; el < 10000; el += 700) {
      await sleep(700);
      const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      const st = JSON.parse(s.result.result.value || '{}');
      if (st.w > 0 && st.au) { ok = true; break; }
    }
    console.log(`${ok ? 'pass' : 'no-video'} tr=${c.tr ? 'Y' : 'N'} ${c.host} ${c.name}`);
  }
  ws.close();
})().catch(e => console.error(e.message));

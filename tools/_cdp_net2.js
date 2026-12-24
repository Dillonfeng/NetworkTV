const http = require('http');
function getJSON(port, path) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port, path }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
(async () => {
  const url = process.argv[2]; const sec = Number(process.argv[3] || 25); const port = Number(process.argv[4] || 9444);
  const list = await getJSON(port, '/json'); const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (m2, p) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m2, params: p })); });
  const rows = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Network.requestWillBeSent') {
      const q = m.params.request; const t = m.params.type;
      if ((t === 'XHR' || t === 'Fetch' || /m3u8|mp4/i.test(q.url)) && !/\.(js|css|png|jpg|woff2?)(\?|$)/.test(q.url)) rows.push({ rid: m.params.requestId, t, url: q.url, post: q.postData });
    }
    if (m.method === 'Network.responseReceived') { const r = rows.find(x => x.rid === m.params.requestId); if (r) r.status = m.params.response.status; }
  };
  await new Promise(r => { ws.onopen = r; });
  await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await send('Page.navigate', { url });
  await new Promise(r => setTimeout(r, sec * 1000));
  for (const r of rows) console.log(r.status + '\t' + r.t + '\t' + r.url.slice(0, 200) + (r.post ? '\n\tPOST=' + r.post.slice(0, 200) : ''));
  const st = await send('Runtime.evaluate', { expression: `(()=>{const v=document.querySelectorAll('video');let o=[];v.forEach(x=>o.push({src:(x.currentSrc||'').slice(0,200),rs:x.readyState,err:x.error&&x.error.code}));return JSON.stringify({v:o,text:(document.body.innerText||'').slice(0,400)})})()`, returnByValue: true });
  console.log('--- state ---'); console.log(st.result && st.result.value);
  ws.close();
})();
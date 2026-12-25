// 无头浏览器实测怀柔广电网：抓全部网络请求，找直播流/接口
// 由外层启动 Edge(headless) 后调用，连 9333 CDP
const CDP_PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let list = null;
  for (let i = 0; i < 30; i++) {
    try { list = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/list')).json(); if (list && list.length) break; } catch (e) {}
    await sleep(1000);
  }
  if (!list) { console.log('CDP 连接失败'); process.exit(1); }
  const page = list.find((t) => t.type === 'page');
  console.log('页面:', page.url, '|', page.title);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (method, params) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const reqs = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (!/\.(png|jpg|jpeg|gif|css|woff|ttf|svg|ico)(\?|$)/i.test(u)) reqs.push(u);
    }
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Network.enable');
  await send('Page.enable');
  await sleep(25000); // 等 SPA 加载与接口调用
  // 页面文本与直播线索
  const info = await send('Runtime.evaluate', { expression: 'JSON.stringify({title:document.title,text:(document.body.innerText||"").slice(0,900),links:[...document.querySelectorAll("a")].map(a=>a.textContent.trim()+"="+a.href).filter(s=>s.length>2).slice(0,40)})', returnByValue: true });
  console.log('页面信息:', info && info.result ? info.result.value : '(无)');
  console.log('--- 网络请求(' + reqs.length + ') ---');
  const uniq = [...new Set(reqs)];
  uniq.forEach((u) => console.log(' ', u.slice(0, 160)));
  const streams = uniq.filter((u) => /\.(m3u8|flv)(\?|$)/i.test(u) || /live|player|stream|channel/i.test(u));
  console.log('--- 直播相关(' + streams.length + ') ---');
  streams.forEach((u) => console.log(' *', u));
  process.exit(0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });

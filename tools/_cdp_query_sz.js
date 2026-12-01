// 查询 CH 里的深圳频道
(async () => {
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const p = list.find(t => t.type === 'page' && /tv_ui/.test(t.url)) || list.find(t => t.type === 'page');
  if (!p) { console.log('no page'); process.exit(1); }
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  function send(m, params) {
    return new Promise((res, rej) => {
      const mid = ++id;
      pending.set(mid, { res, rej });
      ws.send(JSON.stringify({ id: mid, method: m, params: params || {} }));
    });
  }
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const h = pending.get(m.id); pending.delete(m.id);
      if (m.error) h.rej(new Error(m.error.message)); else h.res(m.result);
    }
  });
  await new Promise(r => ws.addEventListener('open', r));

  // 查 CH 里含"深圳"的条目
  const r = await send('Runtime.evaluate', {
    expression: `(function(){
      var sz = CH.filter(function(c){return /深圳/.test(c[0])}).map(function(c){return {name:c[0],url:c[5],prov:c[2]}});
      return {total: CH.length, sz: sz, szIdx: CH.map(function(c,i){return /深圳/.test(c[0])?i:-1}).filter(function(x){return x>=0})};
    })()`,
    returnByValue: true
  });
  console.log(JSON.stringify(r.result.value, null, 2));
  ws.close();
})();

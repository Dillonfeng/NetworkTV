const http = require('http'), fs = require('fs');
function getJson(port) { return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const name = process.argv[2], secs = parseInt(process.argv[3] || '60', 10);
  const pages = await getJson('9230'); const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {}; const out = [];
  const t0 = Date.now();
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; return; }
    if (m.method === 'Runtime.consoleAPICalled') { const txt = (m.params.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' '); out.push('[' + ((Date.now() - t0) / 1000).toFixed(1) + 's ' + m.params.type + '] ' + txt); }
    if (m.method === 'Runtime.exceptionThrown') out.push('EXC ' + JSON.stringify(m.params.exceptionDetails.text));
  };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, timeout: 60000 }); if (r.result && r.result.exceptionDetails) return 'EXC ' + JSON.stringify(r.result.exceptionDetails); return r.result && r.result.result ? r.result.result.value : null; };
  await send('Runtime.enable', {});
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  await ev(`play(${idx})`);
  await sleep(secs * 1000);
  const st = await ev(`(function(){var v=video;var h=hls;var lv=h&&h.levels?h.levels.length:0;var b=[];try{for(var i=0;i<v.buffered.length;i++)b.push([+v.buffered.start(i).toFixed(1),+v.buffered.end(i).toFixed(1)])}catch(e){}
    return{ct:+v.currentTime.toFixed(1),rs:v.readyState,paused:v.paused,vd:v.videoWidth,buf:b,srcIdx:S.srcIdx,src:(srcList(CH[S.cur][5])[S.srcIdx]||''),netRetry:S.netRetry,recov:S.recovCount,reload:S.reloadCount,tr:S.trMode,levels:lv,started:S.playStarted,liveEdge:(h&&h.liveSyncPosition)?+h.liveSyncPosition.toFixed(1):null,frag:(h&&h.levels&&h.levels[0])?h.levels[0].details&&h.levels[0].details.fragments.length:null}})()`);
  fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\log_' + name + '.txt', out.join('\n') + '\n\nSTATE ' + JSON.stringify(st, null, 1), 'utf8');
  console.log(JSON.stringify(st, null, 1));
  console.log('日志行数', out.length);
  ws.close();
})();

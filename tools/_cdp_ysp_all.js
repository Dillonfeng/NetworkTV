// 批量检查：逐个打开 OFF_YSP 里的频道，看是否真的走央视频官方页、官方页是否判失败
// node tools/_cdp_ysp_all.js [每台等待秒] [端口]
const WAIT = +(process.argv[2] || 12);
const PORT = +(process.argv[3] || 9222);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function list() {
  for (let i = 0; i < 40; i++) {
    try { return await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json(); } catch (e) {}
    await sleep(500);
  }
  throw new Error('CDP 不可用');
}
function conn(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map();
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); }
    });
    ws.addEventListener('open', () => res({
      ev: async (expr) => {
        const r = await new Promise((r2, j2) => { const mid = ++id; pending.set(mid, { r: r2, j: j2 }); ws.send(JSON.stringify({ id: mid, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });
        if (r && r.exceptionDetails) return 'EVAL-ERR ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || '').slice(0, 120);
        return r && r.result ? r.result.value : undefined;
      }
    }));
    ws.addEventListener('error', rej);
  });
}

(async () => {
  const tabs = await list();
  const main = tabs.find((t) => t.type === 'page' && /tv_ui/.test(t.url)) || tabs.find((t) => t.type === 'page');
  const c = await conn(main.webSocketDebuggerUrl);
  const names = await c.ev('Object.keys(OFF_YSP)');
  const chNames = await c.ev('CH.map(function(x){return x[0]})');
  if (!Array.isArray(names) || !Array.isArray(chNames)) { console.log('取频道失败', names, chNames); process.exit(2); }
  const ok = [], bad = [];
  for (const nm of names) {
    const i = chNames.indexOf(nm);
    if (i < 0) { console.log('!! 频道表里没有 ' + nm); bad.push(nm + '(无频道条目)'); continue; }
    await c.ev('stop()');
    await sleep(300);
    await c.ev('play(' + i + ')');
    await sleep(WAIT * 1000);
    const st = await c.ev('(function(){var w=document.getElementById("offv");return JSON.stringify({off:S.offMode,host:S.offHost,fail:S.offFail,url:w?w.getURL():"",pid:OFF_YSP[' + JSON.stringify(nm) + ']})})()');
    let o = {}; try { o = JSON.parse(st); } catch (e) { o = { raw: st }; }
    // 官方页 guest 的画面状态
    let gs = '';
    try {
      const t2 = await list();
      const g = t2.find((t) => (t.url || '').indexOf('pid=' + o.pid) >= 0);
      if (g) {
        const gc = await conn(g.webSocketDebuggerUrl);
        gs = await gc.ev("(function(){var v=document.querySelector('.tv-main-con-l video')||document.querySelector('video');return JSON.stringify({w:v?v.videoWidth:0,rs:v?v.readyState:-1,t:v?+v.currentTime.toFixed(1):-1})})()");
      } else gs = 'no-guest';
    } catch (e) { gs = 'guest-err'; }
    const line = nm + ' pid=' + o.pid + ' host=' + o.host + ' off=' + o.off + ' fail=' + o.fail + ' ' + gs;
    const yspOk = o.host === 'ysp' && o.off === true && o.fail === false && /"w":\s*[1-9]/.test(String(gs));
    if (yspOk) { ok.push(nm); console.log('OK   ' + line); }
    else { bad.push(line); console.log('BAD  ' + line); }
  }
  console.log('\n=== 汇总: OK ' + ok.length + ' / 异常 ' + bad.length);
  bad.forEach((b) => console.log('  - ' + b));
  process.exit(0);
})().catch((e) => { console.log('ERR', e && e.message); process.exit(1); });

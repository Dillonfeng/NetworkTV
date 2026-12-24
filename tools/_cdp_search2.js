const PORT = +(process.argv[2] || 9222);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = list.find(t => t.type === 'page' && /tv_ui/.test(t.url)) || list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await new Promise(r => ws.onopen = r);
  const ev = (expr) => new Promise(res => { const i = ++id; pend.set(i, m => res(m.result && m.result.result && m.result.result.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });

  // 回到主界面
  await ev("(function(){if(typeof back==='function')back();})()");
  await sleep(800);
  console.log('A 回主界面 screen=', await ev("S.screen"), ' 网格=', await ev("gridEls.length"));

  await ev("(function(){var q=document.getElementById('q');q.value='济南';q.dispatchEvent(new Event('input'))})()");
  await sleep(600);
  console.log('B 搜济南 网格=', await ev("gridEls.length"), ' curList=', await ev("curList().length"));

  await ev("(function(){var q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'))})()");
  await sleep(1500);
  console.log('C 清空后 网格=', await ev("gridEls.length"), ' curList=', await ev("curList().length"), ' S.q=', JSON.stringify(await ev("S.q")));

  await ev("(function(){var q=document.getElementById('q');q.value='zzzzz';q.dispatchEvent(new Event('input'))})()");
  await sleep(400);
  console.log('D 无结果 网格=', await ev("gridEls.length"), ' 提示=', await ev("document.getElementById('qcnt').textContent"));

  await ev("(function(){var q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'))})()");
  await sleep(1200);
  console.log('E 再清空 网格=', await ev("gridEls.length"));

  console.log('F 分类过滤仍正常? 切到山东后 grid=', await ev("(function(){S.cat='山东';renderGrid();return gridEls.length})()"));
  await ev("(function(){S.cat='All';renderGrid();})()");
  ws.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
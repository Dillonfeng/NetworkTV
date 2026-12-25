// UI 搜索功能实测：是否存在、过滤是否生效、回车是否起播、清空是否恢复
const PORT = +(process.argv[2] || 9222);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = list.find(t => t.type === 'page' && /tv_ui/.test(t.url)) || list.find(t => t.type === 'page');
  if (!page) throw new Error('no page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await new Promise(r => ws.onopen = r);
  const evalJS = (expr) => new Promise(res => { const i = ++id; pend.set(i, m => res(m.result && m.result.result && m.result.result.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });

  console.log('1) 搜索框存在 =', await evalJS("!!document.getElementById('q')"));
  console.log('2) 初始频道总数 =', await evalJS("CH.length"));
  console.log('3) 输入「济南」后命中 =', await evalJS("(function(){var q=document.getElementById('q');q.value='济南';q.dispatchEvent(new Event('input'));return curList().length})()"));
  await sleep(300);
  console.log('   网格卡片数 =', await evalJS("gridEls.length"));
  console.log('   命中提示 =', await evalJS("document.getElementById('qcnt').textContent"));
  console.log('   前 8 条 =', await evalJS("JSON.stringify(curList().slice(0,8).map(function(x){return x[0]}))"));
  console.log('4) 搜分类名「山东」= ', await evalJS("(function(){var q=document.getElementById('q');q.value='山东';q.dispatchEvent(new Event('input'));return curList().length})()"));
  console.log('   其中含历城 =', await evalJS("curList().some(function(x){return x[0]==='济南历城'})"));
  console.log('5) 清空恢复 =', await evalJS("(function(){var q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'));return curList().length})()"));
  await sleep(200);
  console.log('   清空后卡片数 =', await evalJS("gridEls.length"));
  console.log('6) 搜「历城」+ 回车起播 =', await evalJS("(function(){var q=document.getElementById('q');q.value='历城';q.dispatchEvent(new Event('input'));return curList().length})()"));
  await evalJS("(function(){var q=document.getElementById('q');q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()");
  await sleep(6000);
  console.log('   S.cur =', await evalJS("S.cur"), ' 屏幕 =', await evalJS("S.screen"));
  console.log('   当前台 =', await evalJS("S.cur>=0?CH[S.cur][0]:'—'"));
  console.log('   视频状态 =', await evalJS("(function(){var v=document.querySelector('#video');return v?('readyState='+v.readyState+' err='+(v.error?v.error.code:0)+' t='+v.currentTime.toFixed(1)):'无video'})()"));
  console.log('   错误提示 =', await evalJS("(function(){var s=document.getElementById('spinner');return s&&s.querySelector('.err')?s.textContent.trim().slice(0,60):'(无)'})()"));
  ws.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
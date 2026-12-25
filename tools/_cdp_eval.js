// tools/_cdp_eval.js  通用 CDP 求值/刷新：node tools/_cdp_eval.js 9222 "reload" | "表达式"
const PORT=+(process.argv[2]||9222);
const EXPR=process.argv[3]||'1+1';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();
  const page=list.find(t=>t.type==='page'&&/tv_ui/.test(t.url))||list.find(t=>t.type==='page');
  if(!page) throw new Error('无页面');
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  let id=0; const pending=new Map();
  const send=(m,p)=>new Promise((res,rej)=>{ const mid=++id; pending.set(mid,{res,rej}); ws.send(JSON.stringify({id:mid,method:m,params:p||{}})); });
  ws.addEventListener('message',ev=>{ let m; try{m=JSON.parse(ev.data);}catch(e){return;} if(m.id&&pending.has(m.id)){ const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(m.error.message)):p.res(m.result); } });
  await new Promise((res,rej)=>{ ws.addEventListener('open',res); ws.addEventListener('error',rej); });
  await send('Runtime.enable',{}); await send('Page.enable',{});
  if(EXPR==='reload'){
    await send('Page.reload',{ignoreCache:true});
    await sleep(6000);
    const r=await send('Runtime.evaluate',{expression:'CH.length',returnByValue:true});
    console.log('reload 完成，CH 条数='+(r&&r.result?r.result.value:'?'));
  } else {
    const r=await send('Runtime.evaluate',{expression:EXPR,returnByValue:true});
    if(r&&r.exceptionDetails) console.log('异常: '+JSON.stringify(r.exceptionDetails).slice(0,300));
    else console.log(JSON.stringify(r&&r.result?r.result.value:null));
  }
  ws.close();
})().catch(e=>{console.log('ERR '+e.message);process.exit(1)});
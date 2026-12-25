// 帧探针：直接读 video 解码帧的亮度/帧号，绕开窗口合成器
// 用法: node tools/_frame_probe.js <台名> [秒]
const NAME = process.argv[2];
const DUR = +(process.argv[3] || 18);
const PORT = +(process.argv[4] || 9222);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fs = require('fs');

async function findPage() {
  for (let i = 0; i < 20; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const p = list.find((t) => t.type === 'page' && /tv_ui/.test(t.url)) || list.find((t) => t.type === 'page');
      if (p) return p;
    } catch (e) {}
    await sleep(500);
  }
  throw new Error('CDP 页面未找到');
}

(async () => {
  const page = await findPage();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (m, q) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: q || {} })); });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || ''));
    return r && r.result ? r.result.value : undefined;
  };
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  ws.addEventListener('message', (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result); }
  });
  await send('Runtime.enable', {});

  const names = await evalJs('CH.map(function(c){return c[0]})');
  const idx = names.indexOf(NAME);
  if (idx < 0) { console.log('找不到频道 ' + NAME); process.exit(2); }

  const grab = `(function(){
    var v=document.querySelector("video");
    if(!v) return {err:"no video"};
    if(!v.videoWidth) return {err:"no width",ct:v.currentTime,fr:-1};
    var c=document.createElement("canvas");c.width=120;c.height=68;
    var g=c.getContext("2d");g.drawImage(v,0,0,120,68);
    var d;try{d=g.getImageData(0,0,120,68).data}catch(e){return {err:"tainted"}}
    var s=0,mx=0,n=d.length/4,pure=0;
    for(var i=0;i<d.length;i+=4){var l=d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114;s+=l;if(l>mx)mx=l;if(l<8)pure++;}
    var f=-1;try{f=v.getVideoPlaybackQuality().totalVideoFrames}catch(e){}
    return {w:v.videoWidth,h:v.videoHeight,ct:+v.currentTime.toFixed(2),fr:f,mean:+(s/n).toFixed(1),max:+mx.toFixed(0),black:+(pure/n*100).toFixed(0),png:c.toDataURL("image/png")};
  })()`;

  await evalJs('play(' + idx + ')');
  const t0 = Date.now();
  let lastPng = null, rows = [], frs = [];
  while (Date.now() - t0 < DUR * 1000) {
    await sleep(1300);
    const st = await evalJs(grab);
    const el = Math.round((Date.now() - t0) / 1000);
    if (!st || st.err) { console.log('  ' + el + 's ERR ' + (st && st.err)); continue; }
    if (st.fr >= 0) frs.push(st.fr);
    rows.push(st);
    console.log('  ' + el + 's ct=' + st.ct + ' fr=' + st.fr + ' ' + st.w + 'x' + st.h + ' 亮度=' + st.mean + ' 峰值=' + st.max + ' 纯黑像素=' + st.black + '%');
  }
  const last = rows[rows.length - 1];
  if (last && last.png) {
    lastPng = last.png;
    fs.writeFileSync(process.argv[5] || 'E:/Home PC/NetworkTV/tools/_frame_last.png', Buffer.from(lastPng.split(',')[1], 'base64'));
  }
  const dFr = frs.length > 1 ? frs[frs.length - 1] - frs[0] : 0;
  const means = rows.map((r) => r.mean);
  const meanMin = Math.min.apply(null, means), meanMax = Math.max.apply(null, means);
  console.log('---');
  console.log('采样 ' + rows.length + ' 次  帧号增量=' + dFr + '  亮度区间=' + meanMin.toFixed(1) + '~' + meanMax.toFixed(1));
  const verdict = (meanMin > 12 && meanMax - meanMin > 0.5 && dFr > 0) ? '有画面且在动' : (meanMin > 12 ? '有画面' : '接近纯黑');
  console.log('判定: ' + verdict);
  process.exit(0);
})();
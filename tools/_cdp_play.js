// CDP 自动实测真实播放：自动打开频道、逐秒采样、抓 hls 错误
// 用法: node tools/_cdp_play.js CCTV-13 40        单频道
//       node tools/_cdp_play.js ALL 18            所有 CCTV 频道，每台 18s
const ARG = (process.argv[2] || 'CCTV-1').toUpperCase();
const DUR = +(process.argv[3] || 40);
const PORT = +(process.argv[4] || 9222);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  let id = 0;
  const pending = new Map();
  let events = [];
  let hlsErrors = [];

  function send(method, params) {
    return new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    });
  }
  async function evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
    return r && r.result ? r.result.value : undefined;
  }

  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  ws.addEventListener('message', (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = (m.params.args || []).map((a) => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
      if (/\[play\]|\[src\]|\[probe\]|\[hls error\]|\[PIPE\]|\[stall\]|\[fallback\]/.test(txt)) {
        events.push(txt);
        if (/hls error/.test(txt)) hlsErrors.push(txt);
      }
    }
  });
  await send('Runtime.enable', {});
  // 让页面处于前台：窗口被遮挡时 Chromium 会停出帧，会让「黑屏」误判
  try { await send('Page.bringToFront', {}); } catch (e) {}

  const names = await evalJs('CH.map(function(c){return c[0]})');
  let targets;
  if (ARG === 'ALL') {
    targets = names.map((n, i) => ({ n, i })).filter((x) => /^CCTV-/.test(x.n));
  } else if (ARG === 'MIX') {
    // 混合抽样：轮播(VOD) + 卫视，覆盖「播一会儿就黑」的不同源类型。
    // 央视走官方 webview（不走 video 元素），这类指标测不到，故不纳入。
    const want = ['六姊妹', '庆余年2', '花千骨', '湖南卫视', '浙江卫视', '东方卫视', '江苏卫视', '北京卫视'];
    targets = want.map((n) => ({ n, i: names.indexOf(n) })).filter((x) => x.i >= 0);
  } else {
    const i = names.indexOf(ARG);
    if (i < 0) { console.log('找不到频道 ' + ARG); process.exit(2); }
    targets = [{ n: ARG, i }];
  }
  const verbose = ARG !== 'ALL';
  const rows = [];

  for (const tg of targets) {
    events = []; hlsErrors = [];
    const t0 = Date.now();
    let prevCt = null, playedSec = 0, lastAdvanceAt = Date.now();
    let startedAt = 0, stalls = 0, stallList = [];
    let maxBuf = 0, finalSrc = 0, trSeen = false;
    let blackSec = 0, blackRun = 0;
    try {
      await evalJs('play(' + tg.i + ')');
      for (let t = 0; Date.now() - t0 < DUR * 1000; t += 1000) {
        await sleep(1000);
        const st = await evalJs('(function(){var v=document.querySelector("video");var b=0;try{if(v.buffered.length)b=v.buffered.end(v.buffered.length-1)-v.currentTime}catch(e){}var f=0;try{if(v.getVideoPlaybackQuality)f=v.getVideoPlaybackQuality().totalVideoFrames}catch(e){}var m=-1,bl=-1;try{if(v.videoWidth){var cc=document.createElement("canvas");cc.width=64;cc.height=36;var gg=cc.getContext("2d");gg.drawImage(v,0,0,64,36);var dd=gg.getImageData(0,0,64,36).data;var ss=0,pp=0,nn=dd.length/4;for(var ii=0;ii<dd.length;ii+=4){var ll=dd[ii]*0.299+dd[ii+1]*0.587+dd[ii+2]*0.114;ss+=ll;if(ll<8)pp++}m=+(ss/nn).toFixed(1);bl=+(pp/nn*100).toFixed(0)}}catch(e){}return {ct:+v.currentTime.toFixed(2),p:v.paused,buf:+b.toFixed(2),src:S.srcIdx||0,net:S.netRetry||0,tr:!!S.trMode,rs:v.readyState,err:v.error?v.error.code:0,ns:v.networkState,fr:f,m:m,bl:bl}})()');
        if (!st) break;
        const el = Math.round((Date.now() - t0) / 1000);
        // 黑屏判据：canvas 实测亮度。帧计数在窗口非前台时会假死，不能当判据
        if (!st.p && st.m >= 0) {
          if (st.m < 12 && st.bl > 85) blackRun++; else blackRun = 0;
          if (blackRun === 2) { blackSec++; blackRun = 0; stallList.push(el + 's(黑屏 m=' + st.m + ')'); }
        }
        if (prevCt !== null && !st.p) {
          const d = st.ct - prevCt;
          if (d > 0.05 && d < 5) { playedSec += d; lastAdvanceAt = Date.now(); if (!startedAt) startedAt = el; }
          else if (Date.now() - lastAdvanceAt > 1500 && st.buf < 2.5) {
            stalls++; stallList.push(el + 's(buf=' + st.buf + ')'); lastAdvanceAt = Date.now();
          }
        }
        prevCt = st.ct;
        maxBuf = Math.max(maxBuf, st.buf); finalSrc = st.src; trSeen = trSeen || st.tr;
        if (verbose) console.log('  ' + el + 's ct=' + st.ct + ' buf=' + st.buf + ' 源#' + (st.src + 1) + ' 重试=' + st.net + (st.tr ? ' 转码' : '') + (st.p ? ' [paused]' : '') + ' rs=' + st.rs + (st.err ? ' ❗媒体错误=' + st.err : ''));
      }
    } catch (e) { console.log(tg.n + ' 采样中断: ' + e.message); }
    const observed = Math.round((Date.now() - t0) / 1000);
    const ok = playedSec >= Math.max(3, observed * 0.6) && stalls <= 1 && hlsErrors.length === 0 && blackSec === 0;
    const probe = (events.find((x) => x.indexOf('[probe]') >= 0) || '').replace('[probe] ', '').slice(0, 78);
    rows.push({ n: tg.n, ok, startedAt, playedSec, observed, stalls, maxBuf, finalSrc, trSeen, hlsErrors: hlsErrors.length, probe, stallList, events, blackSec });
    console.log((ok ? '✅ ' : '❌ ') + tg.n + '  起播' + (startedAt ? startedAt + 's' : '失败') +
      '  播放' + playedSec.toFixed(0) + '/' + observed + 's  卡顿' + stalls + '  黑屏' + blackSec + '  缓冲' + maxBuf.toFixed(0) + 's  源#' + (finalSrc + 1) +
      (trSeen ? ' 转码' : '') + '  错误' + hlsErrors.length);
    if (!ok) {
      if (probe) console.log('   probe: ' + probe);
      if (stallList.length) console.log('   卡顿点: ' + stallList.join(', '));
      if (hlsErrors.length) console.log('   hls: ' + hlsErrors.slice(0, 2).join(' | '));
      const ev = events.filter((x) => /\[src\]|\[stall\]|\[fallback\]/.test(x));
      if (ev.length) console.log('   事件: ' + ev.slice(-4).join(' | '));
    }
  }

  const pass = rows.filter((r) => r.ok).length;
  console.log('\n==== 汇总: 通过 ' + pass + '/' + rows.length + ' ====');
  console.log('频道        起播  播放/观察  卡顿  黑屏  错误  源');
  rows.forEach((r) => console.log((r.ok ? '✅ ' : '❌ ') + r.n.padEnd(9) + ' ' +
    (r.startedAt ? String(r.startedAt).padStart(3) + 's' : ' ---') + '  ' +
    (r.playedSec.toFixed(0) + '/' + r.observed + 's').padEnd(10) + '  ' + String(r.stalls).padStart(3) + '  ' +
    String(r.blackSec).padStart(4) + '  ' +
    String(r.hlsErrors).padStart(4) + '  #' + (r.finalSrc + 1) + (r.trSeen ? ' 转码' : '')));
  ws.close();
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });

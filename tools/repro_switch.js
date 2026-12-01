const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJson() { return new Promise(res => http.get('http://127.0.0.1:9229/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
function ffmpegCount() {
  try { return execFileSync('tasklist', ['/FI', 'IMAGENAME eq ffmpeg.exe', '/NH'], { encoding: 'utf8' }).split('\n').filter(x => x.trim()).length; }
  catch (e) { return -1; }
}
function trDirs() {
  const root = path.join(os.tmpdir(), 'networktv-tr');
  if (!fs.existsSync(root)) return 0;
  return fs.readdirSync(root).filter(d => fs.statSync(path.join(root, d)).isDirectory()).length;
}
(async () => {
  const pages = await getJson();
  const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
  let id = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  await new Promise(r => ws.onopen = r);
  function send(method, params) {
    return new Promise((resolve, reject) => { const i = ++id; const t = setTimeout(() => { delete pending[i]; reject(new Error('cdp timeout')); }, 25000); pending[i] = m => { clearTimeout(t); resolve(m); }; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  }
  await send('Runtime.enable');
  const expr = `(()=>{const v=video,h=hls,bc=h&&h.bufferController;const t=bc&&bc.tracks||{};return JSON.stringify({w:v.videoWidth,au:t.audio?t.audio.codec:null})})()`;
  const names = ['CCTV1综合', 'CCTV2财经', 'CCTV4中文国际', 'CCTV5体育', 'CCTV6电影'];
  for (const n of names) {
    const idx = (await send('Runtime.evaluate', { expression: `CH.findIndex(x=>x[0]==='${n}')`, returnByValue: true })).result.result.value;
    if (idx < 0) { console.log('NOT FOUND', n); continue; }
    await send('Runtime.evaluate', { expression: `play(${idx})`, returnByValue: true });
    let st = { w: 0, au: null }, ok = false, ms = 0;
    const t0 = Date.now();
    for (let el = 0; el < 15000; el += 700) {
      await sleep(700);
      const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      st = JSON.parse(s.result.result.value || '{}');
      if (st.w > 0 && st.au) { ok = true; ms = Date.now() - t0; break; }
    }
    console.log(`${ok ? 'pass' : 'no-video'} ${String(ms).padStart(5)}ms ffmpeg=${ffmpegCount()} trDirs=${trDirs()} ${n}`);
  }
  await sleep(2000);
  console.log('after all: ffmpeg=', ffmpegCount(), 'trDirs=', trDirs());
  ws.close();
})().catch(e => console.error(e.message));

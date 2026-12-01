const fs=require('fs');
// ---------- main.js ----------
let m=fs.readFileSync('E:/Home PC/NetworkTV/main.js','utf8');
const M1a="let minKbps = Infinity, segMs = 0, dims = null;";
const M1b="let minKbps = Infinity, segMs = 0, dims = null, needKbps = 0;";
if(!m.includes(M1a))throw new Error('M1 miss'); m=m.replace(M1a,M1b);
const M2a="          const buf = await readLimited(r.res, 524288);";
const M2b="          const _cl = parseInt(r.res.headers['content-length'] || '0', 10);\n          const buf = await readLimited(r.res, 524288);";
if(!m.includes(M2a))throw new Error('M2 miss'); m=m.replace(M2a,M2b);
const M3a="          minKbps = Math.min(minKbps, Math.round(buf.length * 8 / ms));";
const M3b="          minKbps = Math.min(minKbps, Math.round(buf.length * 8 / ms));\n          if (_cl > 524288 && seg.dur) needKbps = Math.max(needKbps, Math.round(_cl * 8 / 1000 / seg.dur));";
if(!m.includes(M3a))throw new Error('M3 miss'); m=m.replace(M3a,M3b);
const M4a="return { ok: true, totalMs: Date.now() - t0, segMs, kbps: minKbps, w: dims ? dims.w : 0, h: dims ? dims.h : 0, codec: (dims && dims.codec) || '' };";
const M4b="return { ok: true, totalMs: Date.now() - t0, segMs, kbps: minKbps, need: needKbps, w: dims ? dims.w : 0, h: dims ? dims.h : 0, codec: (dims && dims.codec) || '' };";
if(!m.includes(M4a))throw new Error('M4 miss'); m=m.replace(M4a,M4b);
// 转码窗口 2s -> 4s（40 秒可用缓冲）
const M5a="'-f', 'hls', '-hls_time', '2', '-hls_init_time', '0.5', '-hls_list_size', '10',";
const M5b="'-f', 'hls', '-hls_time', '4', '-hls_init_time', '0.5', '-hls_list_size', '10',";
if(!m.includes(M5a))throw new Error('M5 miss'); m=m.replace(M5a,M5b);
fs.writeFileSync('E:/Home PC/NetworkTV/main.js',m);
// ---------- tv_ui.html ----------
let s=fs.readFileSync('E:/Home PC/NetworkTV/tv_ui.html','utf8');
const U1a="'CCTV-1':'tsfile/live/1013_1','CCTV-13':'tsfile/live/1025_1',";
const U1b="";
if(!s.includes(U1a))throw new Error('U1 miss'); s=s.replace(U1a,U1b);
// 排序：alpha<1 的源降档（不卡优先）
const U2a="for(var k=0;k<rs.length;k++){ var t=tier(rs[k]); if(isBadSrc(urls[k]))t=9;";
const U2b="for(var k=0;k<rs.length;k++){ var t=tier(rs[k]); if(isBadSrc(urls[k]))t=9; var _nd=rs[k]&&rs[k].need?rs[k].need*1000:0; if(_nd>0&&rs[k].kbps&&(rs[k].kbps/_nd)<1) t+=1.5;";
if(!s.includes(U2a))throw new Error('U2 miss'); s=s.replace(U2a,U2b);
// DEEP 缓冲：24 秒稳态（4 秒片 × 6 片）
const U3a=" o.liveSyncDurationCount=7;o.liveMaxLatencyDurationCount=15;o.maxLiveSyncPlaybackRate=1.5;";
const U3b=" o.liveSyncDurationCount=6;o.liveMaxLatencyDurationCount=15;o.maxLiveSyncPlaybackRate=1.5;";
if(!s.includes(U3a))throw new Error('U3 miss'); s=s.replace(U3a,U3b);
fs.writeFileSync('E:/Home PC/NetworkTV/tv_ui.html',s);
console.log('PATCH OK');

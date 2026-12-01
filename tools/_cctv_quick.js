// 单次快速验证：playlist + segment（直连 VPS，不经过代理，排除代理干扰）
const http = require('http');
const { URL } = require('url');
const fs = require('fs');

function fetchRaw(url){
  return new Promise((resolve)=>{
    const u = new URL(url);
    const t0 = Date.now();
    const req = http.request({
      method:'GET', hostname:u.hostname, port:u.port, path:u.pathname+u.search,
      timeout:4000, headers:{'User-Agent':'Mozilla/5.0','Connection':'close'}
    }, res=>{
      const c=[]; const max=150*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({s:res.statusCode, b:Buffer.concat(c), t:Date.now()-t0}));
    });
    req.on('error',e=>resolve({e:e.message, t:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({e:'timeout', t:Date.now()-t0})});
    req.end();
  });
}

const cctv = [
  'cctv1','cctv2','cctv3','cctv4','cctv5','cctv5p','cctv6','cctv7','cctv8','cctv9',
  'cctv10','cctv11','cctv12','cctv13','cctv14','cctv15','cctv16','cctv17','cctv4k','cctv8k'
];

(async () => {
  console.log('=== VPS 直连 CCTV playlist + segment ===\n');
  const pass=[], fail=[];
  for(const id of cctv){
    const url = `http://173.208.212.130:8181/720p/${id}.m3u8`;
    const m = await fetchRaw(url);
    if(m.s !== 200 || !m.b?.includes('#EXTM3U')){
      console.log(`❌ ${id}  playlist ${m.s||m.e}  ${m.t}ms`); fail.push(id); continue;
    }
    let seg = null;
    for(const line of m.b.toString('utf8').split(/\r?\n/)){
      const l = line.trim(); if(!l||l.startsWith('#')) continue;
      try { seg = new URL(l, url).href; } catch { seg = l; } break;
    }
    if(!seg){ console.log(`❌ ${id}  no segment line`); fail.push(id); continue; }
    const s = await fetchRaw(seg);
    if(s.s !== 200 || !s.b || s.b.length < 1024){
      console.log(`❌ ${id}  seg ${s.s||s.e}  ${s.b?.length||0}B`); fail.push(id); continue;
    }
    const isTs = s.b[0] === 0x47;
    console.log(`✅ ${id}  seg=${s.b.length}B ${isTs?'TS':'FMP4'} ${s.t}ms`);
    pass.push(id);
  }
  console.log(`\n===== 汇总 =====`);
  console.log(`✅ 活的 (${pass.length}): ${pass.join(', ')}`);
  console.log(`❌ 死的 (${fail.length}): ${fail.join(', ')}`);
})();

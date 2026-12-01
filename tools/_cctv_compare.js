// 对比：直连 VPS vs dist 代理 测 CCTV-1/2/3
const http = require('http');
const { URL } = require('url');

function fetch(url, opts={}){
  return new Promise((resolve)=>{
    const u = new URL(url);
    const t0 = Date.now();
    const req = http.request({
      method:'GET', hostname:u.hostname, port:u.port, path:u.pathname+u.search,
      timeout: opts.timeout || 5000,
      headers: Object.assign({'User-Agent':'Mozilla/5.0','Connection':'close'}, opts.headers||{})
    }, res=>{
      const c=[]; const max = opts.maxLen || 200*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({s:res.statusCode, b:Buffer.concat(c), t:Date.now()-t0}));
    });
    req.on('error',e=>resolve({e:e.message, t:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({e:'timeout', t:Date.now()-t0})});
    req.end();
  });
}

const cctvList = ['cctv1','cctv2','cctv3','cctv4','cctv5','cctv7','cctv8','cctv13'];

(async () => {
  console.log('===== 直连 VPS vs dist 代理 =====\n');
  
  for(const id of cctvList){
    const playlistUrl = `http://173.208.212.130:8181/720p/${id}.m3u8`;
    const proxyPlaylist = `http://127.0.0.1:8321/proxy?u=${encodeURIComponent(playlistUrl)}`;
    
    // 直连 playlist
    const dMan = await fetch(playlistUrl);
    // 代理 playlist
    const pMan = await fetch(proxyPlaylist);
    
    // 找 segment
    let dSeg = null, pSeg = null;
    if(dMan.s===200){
      for(const line of dMan.b.toString('utf8').split(/\r?\n/)){
        const l = line.trim(); if(!l||l.startsWith('#')) continue;
        try { dSeg = new URL(l, playlistUrl).href; } catch { dSeg = l; } break;
      }
    }
    if(pMan.s===200){
      for(const line of pMan.b.toString('utf8').split(/\r?\n/)){
        const l = line.trim(); if(!l||l.startsWith('#')) continue;
        try { pSeg = new URL(l, playlistUrl).href; } catch { pSeg = l; } break;
      }
    }
    
    // 直连 segment
    const dSegRes = dSeg ? await fetch(dSeg, {maxLen: 50*1024}) : null;
    // 代理 segment（用代理 URL）
    let pSegProxied = null;
    if(pSeg){
      if(pSeg.startsWith('http://127.0.0.1:8321')){
        // 已经是代理 URL
        pSegProxied = pSeg;
      } else {
        pSegProxied = `http://127.0.0.1:8321/proxy?u=${encodeURIComponent(pSeg)}`;
      }
    }
    const pSegRes = pSegProxied ? await fetch(pSegProxied, {maxLen: 50*1024}) : null;
    
    console.log(`--- ${id} ---`);
    console.log(`  直连 playlist: ${dMan.s||dMan.e}  ${dMan.t}ms  ${dMan.b?.includes('#EXTM3U')?'M3U8':'-'}`);
    console.log(`  代理 playlist: ${pMan.s||pMan.e}  ${pMan.t}ms  ${pMan.b?.includes('#EXTM3U')?'M3U8':'-'}`);
    if(dSegRes) console.log(`  直连 segment:  ${dSegRes.s||dSegRes.e}  ${dSegRes.b?.length||0}B  ${dSegRes.t}ms`);
    if(pSegRes) console.log(`  代理 segment:  ${pSegRes.s||pSegRes.e}  ${pSegRes.b?.length||0}B  ${pSegRes.t}ms`);
    if(dSeg && pSeg && dSeg !== pSeg) console.log(`  segment URL 不同: 直连vs代理`);
  }
})();

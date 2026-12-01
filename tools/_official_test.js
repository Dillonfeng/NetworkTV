// 测 cctv.com / cctvplus.com / miguvideo.com 官方源
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');

// 启代理
try { require('../main.js'); } catch(e) {}
const PROXY = 'http://127.0.0.1:8321/proxy?u=';

function fetch(url, opts={}){
  return new Promise((resolve,reject)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:opts.timeout||8000,
      headers:{ 'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    }, res=>{
      const c=[]; const max=opts.maxLen||150*1024;
      res.on('data',d=>{c.push(d);if(Buffer.concat(c).length>max)req.destroy()});
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),headers:res.headers}));
    });
    req.on('error',reject);
    req.on('timeout',()=>{req.destroy();reject(new Error('timeout'))});
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetch(PROXY + encodeURIComponent(u), o);

// 候选官方源
const officialCandidates = [
  // CCTV 官方 CDN
  { name:'CCTV-1 官方', url:'http://liveop.cctv.cn/hls/CCTV1bee868714f04ea2af79947bb9b46fc3H/playlist.m3u8' },
  { name:'CCTV-2 官方', url:'http://liveop.cctv.cn/hls/CCTV28bee868714f04ea2af79947bb9b46fc3H/playlist.m3u8' },
  { name:'CCTV-6 官方', url:'http://mobilelive-ds.ysp.cctv.cn/ysp/2013693901.m3u8' },
  { name:'CCTV-4K 官方', url:'https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv4k_mbd.m3u8' },
  // CCTV+ (fastlive)
  { name:'CGTN', url:'https://fastlive.cctvplus.com/out/v1/2b3d8a0c805d437f9dc85b764c2ac599/index.m3u8' },
  // miguvideo 咪咕
  { name:'老故事(咪咕)', url:'http://gslbmgsplive.miguvideo.com/migu/kailu/cctvlaogushi/50/20231109/index.m3u8' },
  // freetv / stream1
  { name:'CCTV-4K (freetv)', url:'https://stream1.freetv.fun/cctv4k-2.ctv' },
  { name:'CCTV-5+ (jdshipin)', url:'https://php.jdshipin.com/TVOD/iptv.php?id=cctv5p' },
  // 140.207.241.x 阿里云
  { name:'CCTV-1 (ali)', url:'http://140.207.241.2:8080/live/program/live/cctv1hd/4000000/mnf.m3u8' },
  { name:'CCTV-2 (ali)', url:'http://140.207.241.2:8080/live/program/live/cctv2/1300000/mnf.m3u8' },
  // go.bkpcp.top
  { name:'CCTV-13', url:'http://go.bkpcp.top/mg/cctv13' },
  // live.264788.xyz
  { name:'CCTV-17', url:'https://live.264788.xyz/channel/cctv17' },
];

(async () => {
  console.log('=== 官方源 segment 验证 ===');
  const results = [];
  for(const c of officialCandidates){
    console.log(`\n[${c.name}] ${c.url}`);
    let res;
    try { res = await proxyFetch(c.url, { timeout: 8000, maxLen: 200*1024 }); }
    catch(e){ console.log(`  ❌ fetch fail: ${e.message}`); continue; }
    console.log(`  playlist HTTP ${res.status} len=${res.body.length}`);
    if(res.status !== 200) continue;
    const body = res.body.toString('utf8');
    if(!body.includes('#EXTM3U')){ console.log('  ❌ not m3u8'); continue; }
    // variant playlist?
    if(body.includes('#EXT-X-STREAM-INF')){
      console.log('  → variant playlist');
      const lines = body.split(/\r?\n/);
      for(let i=0;i<lines.length;i++){
        if(lines[i].trim().startsWith('#EXT-X-STREAM-INF')){
          // 下一行是子 playlist URL
          const child = lines[i+1]?.trim();
          if(child){
            let childUrl; try { childUrl = new URL(child, c.url).href; } catch { childUrl = child; }
            try { res = await proxyFetch(childUrl, { timeout: 8000, maxLen: 200*1024 }); }
            catch(e){ console.log(`  ❌ child fetch fail: ${e.message}`); continue; }
            console.log(`  child HTTP ${res.status}`);
            if(res.status === 200) break;
          }
        }
      }
    }
    const segBody = res.body.toString('utf8');
    let segUrl = null;
    for(const line of segBody.split(/\r?\n/)){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, c.url).href; } catch { segUrl = l; }
      break;
    }
    if(!segUrl){ console.log('  ❌ no segment'); continue; }
    let segRes;
    try { segRes = await proxyFetch(segUrl, { timeout: 8000, maxLen: 75*1024 }); }
    catch(e){ console.log(`  ❌ seg fetch: ${e.message}`); continue; }
    console.log(`  seg HTTP ${segRes.status} size=${segRes.body.length}B`);
    if(segRes.status !== 200) continue;
    if(segRes.body.length < 1024){ console.log('  ❌ seg too small'); continue; }
    console.log(`  ✅ PASS!`);
    results.push({ ...c, segSize: segRes.body.length, segUrl });
  }
  console.log('\n\n========== PASS 汇总 ==========');
  results.forEach(r => console.log(`✅ ${r.name}: ${r.url} (seg ${r.segSize}B)`));
  fs.writeFileSync(path.join(__dirname, '_official_results.json'), JSON.stringify(results, null, 2));
})();

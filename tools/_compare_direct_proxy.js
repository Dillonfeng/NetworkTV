// 关键对比：直连 vs 代理 vs Electron 原生
const http = require('http'), https = require('https');
const { URL } = require('url');
try { require('../main.js'); } catch(e) {}

function fetchDirect(url){
  return new Promise((resolve,reject)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:8000,
      headers:{ 'User-Agent':'Mozilla/5.0', 'Connection':'close' }
    }, res=>{
      const c=[]; const max=150*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy()});
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),headers:res.headers,time:Date.now()-t0}));
    });
    req.on('error',e=>resolve({error:e.message,time:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({error:'timeout',time:Date.now()-t0})});
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetchDirect('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u));

(async () => {
  const tests = [
    // 阿里云 CDN（大 CDN，应该稳定）
    'https://cctvalih5ca.v.myalicdn.com/live/cctv1_2/index.m3u8',
    'https://cctvalih5ca.v.myalicdn.com/live/cctv13_2/index.m3u8',
    'https://piccpndali.v.myalicdn.com/audio/cctv1_2.m3u8',
    'https://piccpndali.v.myalicdn.com/audio/cctv2_2.m3u8',
    // CCTV 官方
    'http://liveop.cctv.cn/hls/CCTV28bee868714f04ea2af79947bb9b46fc3H/playlist.m3u8',
    'http://mobilelive-ds.ysp.cctv.cn/ysp/2013693901.m3u8',
    // 腾讯云
    'http://cctvtxyh5c.liveplay.myqcloud.com/live/cctv17_2_hd.m3u8',
    // 已有 VPS 对比
    'http://173.208.212.130:8181/720p/cctv1.m3u8',
  ];

  for(const url of tests){
    console.log(`\n${url}`);
    const direct = await fetchDirect(url);
    console.log(`  直连: ${direct.status || direct.error} (${direct.time}ms) body=${direct.body?.length||0}`);
    const proxy = await proxyFetch(url);
    console.log(`  代理: ${proxy.status || proxy.error} (${proxy.time}ms) body=${proxy.body?.length||0}`);
    if(proxy.status === 200 && proxy.body){
      console.log(`  → body前120字节: ${proxy.body.slice(0,120).toString('utf8')}`);
    }
    // 拿第一个 segment 测
    if(proxy.status === 200){
      const body = proxy.body.toString('utf8');
      let segUrl = null;
      for(const line of body.split(/\r?\n/)){
        const l = line.trim();
        if(!l || l.startsWith('#')) continue;
        try { segUrl = new URL(l, url).href; } catch { segUrl = l; }
        break;
      }
      if(segUrl){
        const segDirect = await fetchDirect(segUrl);
        const segProxy = await proxyFetch(segUrl);
        console.log(`  seg直连: ${segDirect.status || segDirect.error} body=${segDirect.body?.length||0}`);
        console.log(`  seg代理: ${segProxy.status || segProxy.error} body=${segProxy.body?.length||0}`);
      }
    }
  }
})();

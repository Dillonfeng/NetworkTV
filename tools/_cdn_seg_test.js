// 境外 CDN manifest 直连/代理 对比 + segment 直连/代理 对比
const http = require('http'), https = require('https');
const { URL } = require('url');
try { require('../main.js'); } catch(e) {}

function fetchDirect(url, opts={}){
  return new Promise((resolve,reject)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:opts.timeout||8000,
      headers:Object.assign({ 'User-Agent':'Mozilla/5.0', 'Host':u.hostname }, opts.headers||{})
    }, res=>{
      const c=[]; const max=opts.maxLen||200*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),time:Date.now()-t0,headers:res.headers}));
    });
    req.on('error',e=>resolve({error:e.message,time:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({error:'timeout',time:Date.now()-t0})});
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetchDirect('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u), o);

(async () => {
  // CNN CloudFront — manifest 代理 200 但 segment 代理 502
  const manifestUrl = 'https://d2ugl2g2gz1giy.cloudfront.net/index.m3u8';
  console.log('=== CNN CloudFront ===');
  const manProxy = await proxyFetch(manifestUrl, { maxLen: 300*1024 });
  console.log(`manifest proxy: ${manProxy.status} body=${manProxy.body?.length||0}B`);
  if(manProxy.body){
    const body = manProxy.body.toString('utf8');
    console.log('body前300:', body.slice(0,300));
    // variant playlist → 找子 playlist
    let actualManUrl = manifestUrl;
    let actualBody = body;
    if(body.includes('#EXT-X-STREAM-INF')){
      const lines = body.split(/\r?\n/);
      for(let i=0;i<lines.length;i++){
        if(lines[i].includes('#EXT-X-STREAM-INF')){
          const child = lines[i+1]?.trim();
          if(child){
            const childUrl = new URL(child, manifestUrl).href;
            console.log(`子playlist: ${childUrl}`);
            const childProxy = await proxyFetch(childUrl, { maxLen: 300*1024 });
            console.log(`child proxy: ${childProxy.status} body=${childProxy.body?.length||0}B`);
            if(childProxy.status === 200 && childProxy.body){
              actualBody = childProxy.body.toString('utf8');
              actualManUrl = childUrl;
              break;
            }
          }
        }
      }
    }
    
    // 拿 segment
    let segUrl = null;
    for(const line of actualBody.split(/\r?\n/)){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, actualManUrl).href; } catch { segUrl = l; }
      break;
    }
    console.log(`segUrl: ${segUrl}`);
    if(segUrl){
      console.log('\n--- segment 直连 vs 代理 ---');
      const segDirect = await fetchDirect(segUrl, { maxLen: 75*1024 });
      console.log(`seg 直连: ${segDirect.status || segDirect.error} body=${segDirect.body?.length||0}B`);
      const segProxy = await proxyFetch(segUrl, { maxLen: 75*1024 });
      console.log(`seg 代理: ${segProxy.status || segProxy.error} body=${segProxy.body?.length||0}B`);
      if(segProxy.body && segProxy.body.length < 100) console.log('proxy body:', segProxy.body.toString('utf8'));
    }
  }

  // Akamai WION 同样
  console.log('\n\n=== Akamai WION ===');
  const wionMan = 'https://vg-zeefta.akamaized.net/ptnr-yupptv/title-wion/v1/master/611d79b11b77e2f571934fd80ca1413453772ac7/20c3c0d9-0256-43fe-bca6-70fdd490b957/main.m3u8';
  const wionProxy = await proxyFetch(wionMan, { maxLen: 300*1024 });
  console.log(`manifest proxy: ${wionProxy.status} body=${wionProxy.body?.length||0}B`);
  if(wionProxy.body){
    const body = wionProxy.body.toString('utf8');
    console.log('body前300:', body.slice(0,300));
  }
})();

// 专门挖走 CloudFront/Akamai/MediaCdn 等全球 CDN 的台
const fs = require('fs');
const path = require('path');
const http = require('http'), https = require('https');
const { URL } = require('url');

try { require('../main.js'); } catch(e) {}

function fetchDirect(url, opts={}){
  return new Promise((resolve)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:opts.timeout||8000,
      headers:Object.assign({ 'User-Agent':'Mozilla/5.0' }, opts.headers||{})
    }, res=>{
      const c=[]; const max=opts.maxLen||500*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),time:Date.now()-t0}));
    });
    req.on('error',e=>resolve({error:e.message,time:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({error:'timeout',time:Date.now()-t0})});
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetchDirect('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u), o);

// 找哪些走 CloudFront / Akamai / 全球 CDN
const jsonPath = path.join(__dirname, '..', '..', 'ESP32-S3', 'step1_sources', 'github_m3u8_all.json');
const all = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
console.log('total:', all.length);

// 识别域名
const globalCdnPatterns = [
  'cloudfront.net', 'akamaized.net', 'akamaihd.net',
  'fastly.net', 'cfcdn.com', 'v.myalicdn.com', // 阿里云（国内但可能境外）
  'edgesuite.net', 'llnwd.net', // Limelight
  'azureedge.net', 'microsoft.com', // Azure CDN
  'gvt1.com', 'googlevideo.com', // Google
  'cloudflare.com', 'cdn.net', 'medaka.volcengine.com', // 火山引擎
  'cdnvideo.ru', 'cdnmedia.tv', 'mariatvcdn.com', 'bozztv.com',
  'yuppcdn.net', 'vgcdn.net', 'now.amagi.tv', 'playouts.now.amagi.tv',
  'mediadesk.al', 'prostream.al', 'itworkscdn.net',
];

function isGlobalCdn(host){
  if(!host) return false;
  for(const p of globalCdnPatterns) if(host.includes(p)) return true;
  return false;
}

// 收集
const candidates = [];
const seen = new Set();
for(const e of all){
  const url = e.stream_url || '';
  if(!url.startsWith('http')) continue;
  let host; try { host = new URL(url).hostname; } catch { continue; }
  if(!isGlobalCdn(host)) continue;
  if(seen.has(url)) continue;
  seen.add(url);
  candidates.push({ name: e.name, url, host });
}

console.log('境外 CDN 候选:', candidates.length);
candidates.forEach((c,i) => console.log(`[${i}] ${c.name} (${c.host})`));

(async () => {
  console.log('\n=== 批量 segment 验证 ===\n');
  const results = [];
  
  for(let i=0;i<candidates.length;i++){
    const c = candidates[i];
    let manRes;
    try { manRes = await proxyFetch(c.url, { timeout: 6000, maxLen: 400*1024 }); }
    catch(e){ continue; }
    if(manRes.status !== 200 || !manRes.body?.includes('#EXTM3U')) continue;
    
    let body = manRes.body.toString('utf8');
    let baseUrl = c.url;
    
    // variant playlist → 下钻
    if(body.includes('#EXT-X-STREAM-INF')){
      const lines = body.split(/\r?\n/);
      for(let j=0;j<lines.length;j++){
        if(lines[j].includes('#EXT-X-STREAM-INF')){
          const child = lines[j+1]?.trim();
          if(child){
            let childUrl; try { childUrl = new URL(child, c.url).href; } catch { childUrl = child; }
            try {
              const childRes = await proxyFetch(childUrl, { timeout: 6000, maxLen: 400*1024 });
              if(childRes.status === 200 && childRes.body?.includes('#EXTINF')){
                body = childRes.body.toString('utf8');
                baseUrl = childUrl;
                break;
              }
            } catch {}
          }
        }
      }
    }
    
    // 找 segment
    let segUrl = null;
    for(const line of body.split(/\r?\n/)){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, baseUrl).href; } catch { segUrl = l; }
      break;
    }
    if(!segUrl) continue;
    
    let segRes;
    try { segRes = await proxyFetch(segUrl, { timeout: 6000, maxLen: 75*1024 }); }
    catch(e){ continue; }
    if(segRes.status !== 200 || !segRes.body || segRes.body.length < 2048) continue;
    
    const isTs = segRes.body[0] === 0x47;
    console.log(`✅ [${i}] ${c.name} seg=${segRes.body.length}B ${isTs?'TS':'FMP4'} time=${segRes.time}ms | ${c.host}`);
    results.push({ ...c, segSize: segRes.body.length, isTs, segUrl });
  }
  
  console.log(`\n\n========== 通过 (${results.length}) ==========`);
  results.forEach(r => console.log(`✅ ${r.name} | ${r.host} | seg ${r.segSize}B`));
  fs.writeFileSync(path.join(__dirname, '_global_results.json'), JSON.stringify(results, null, 2));
})();

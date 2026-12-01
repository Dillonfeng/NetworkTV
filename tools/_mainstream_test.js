// 快速测主流英文新闻台（CNN/BBC/DW/France24/WION/CNBC等）
const fs = require('fs');
const path = require('path');
const http = require('http'), https = require('https');
const { URL } = require('url');

try { require('../main.js'); } catch(e) {}

function fetch(url, opts={}){
  return new Promise((resolve)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:opts.timeout||5000,
      headers:Object.assign({ 'User-Agent':'Mozilla/5.0' }, opts.headers||{})
    }, res=>{
      const c=[]; const max=opts.maxLen||400*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),time:Date.now()-t0}));
    });
    req.on('error',e=>resolve({error:e.message,time:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({error:'timeout',time:Date.now()-t0})});
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetch('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u), o);

// 候选 URL 手工挑（走已知全球 CDN）
const urls = [
  // CNN CloudFront —— 刚才实测通了
  { name:'CNN', url:'https://d2ugl2g2gz1giy.cloudfront.net/index.m3u8' },
  // WION 印度英语新闻 Akamai
  { name:'WION', url:'https://vg-zeefta.akamaized.net/ptnr-yupptv/title-wion/v1/master/611d79b11b77e2f571934fd80ca1413453772ac7/main.m3u8' },
  // Surya TV CloudFront
  { name:'Surya TV', url:'https://d3dt6rg724ecr3.cloudfront.net/SuryaTv/SuryaTV-HDR10-IN-index.m3u8' },
  // 港台新闻（香港 TVB / RTHK 走 akamaihd）
  { name:'港台新闻', url:'https://rthkcnews-lh.akamaihd.net/i/news31_0@199420/master.m3u8' },
  // 三立台湾
  { name:'三立台湾', url:'https://setlive-lh.akamaihd.net/i/setnews01_0@47945/index.m3u8' },
  // Alarabiya 阿拉伯卫星台（Edgenext）
  { name:'Alarabiya', url:'https://shd-gcp-live.edgenextcdn.net/alarabiya-hd/index.m3u8' },
  // CNBC Arabiya
  { name:'CNBC Arabiya', url:'https://cnbc-live.akamaized.net/playout-hls/cnbc_arabia.m3u8' },
  // CNA 新加坡（MediaDesk）
  { name:'CNA', url:'https://live1.mediadesk.al/cnatvlive.m3u8' },
  // TVB Vietnam（Amagi）
  { name:'TVB Vietnam', url:'https://amg01868-amg01868c3-tvbanywhere-us-4491.playouts.now.amagi.tv/playlist/amg01868-tvbusa-tvbvietnam-tvbanywhereus/playlist.m3u8' },
  // VOA 美国之音（Akamai）
  { name:'VoA TV', url:'https://voa-ingest.akamaized.net/hls/live/203915/VOAPLUS/index.m3u8' },
  // SNT CloudFront
  { name:'SNT', url:'https://d3epa8orr2qy3m.cloudfront.net/snt/index.m3u8' },
  // Discovery 一些走 CloudFront
  { name:'Discovery', url:'https://d1b16tvvxk3tnu.cloudfront.net/index.m3u8' },
  // 一些 bozztv 台
  { name:'TOLOnews', url:'https://tgn.bozztv.com/tolonow/tolonow/playlist.m3u8' },
];

(async () => {
  console.log('=== 主流英文新闻台 segment 验证 ===\n');
  const results = [];
  for(const c of urls){
    let manRes;
    try { manRes = await proxyFetch(c.url, { timeout: 6000 }); }
    catch(e){ console.log(`❌ [${c.name}] fetch fail`); continue; }
    if(manRes.status !== 200 || !manRes.body?.includes('#EXTM3U')){ 
      console.log(`❌ [${c.name}] playlist ${manRes.status || manRes.error}`); continue; 
    }
    
    let body = manRes.body.toString('utf8');
    let baseUrl = c.url;
    let childIndex = 0;
    
    if(body.includes('#EXT-X-STREAM-INF')){
      const lines = body.split(/\r?\n/);
      let found = false;
      for(let j=0;j<lines.length;j++){
        if(lines[j].includes('#EXT-X-STREAM-INF')){
          const child = lines[j+1]?.trim();
          if(child && childIndex++ === 0){ // 只试第一个子 playlist
            let childUrl; try { childUrl = new URL(child, c.url).href; } catch { childUrl = child; }
            const childRes = await proxyFetch(childUrl, { timeout: 6000 });
            if(childRes.status === 200 && childRes.body?.includes('#EXTINF')){
              body = childRes.body.toString('utf8');
              baseUrl = childUrl;
              found = true;
              break;
            }
          }
        }
      }
      if(!found && body.includes('#EXT-X-STREAM-INF')){
        console.log(`❌ [${c.name}] variant child fail`); continue;
      }
    }
    
    let segUrl = null;
    for(const line of body.split(/\r?\n/)){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, baseUrl).href; } catch { segUrl = l; }
      break;
    }
    if(!segUrl){ console.log(`❌ [${c.name}] no segment`); continue; }
    
    let segRes;
    try { segRes = await proxyFetch(segUrl, { timeout: 6000, maxLen: 75*1024 }); }
    catch(e){ console.log(`❌ [${c.name}] seg fetch fail`); continue; }
    if(segRes.status !== 200){ console.log(`❌ [${c.name}] seg ${segRes.status}`); continue; }
    if(!segRes.body || segRes.body.length < 1024){ console.log(`❌ [${c.name}] seg too small: ${segRes.body?.length}`); continue; }
    
    const isTs = segRes.body[0] === 0x47;
    console.log(`✅ [${c.name}] seg=${segRes.body.length}B ${isTs?'TS':'FMP4'} ${segRes.time}ms | ${new URL(c.url).hostname}`);
    results.push({ ...c, segSize: segRes.body.length, isTs });
  }
  
  console.log(`\n===== 通过汇总 (${results.length}) =====`);
  results.forEach(r => console.log(`✅ ${r.name} (${new URL(r.url).hostname}) seg ${r.segSize}B`));
  fs.writeFileSync(path.join(__dirname, '_mainstream_results.json'), JSON.stringify(results, null, 2));
})();

// 精准测：走不同分发链路的卫视源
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
      headers:{ 'User-Agent':'Mozilla/5.0', 'Host':u.hostname }
    }, res=>{
      const c=[]; const max=200*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),time:Date.now()-t0}));
    });
    req.on('error',e=>resolve({error:e.message,time:Date.now()-t0}));
    req.on('timeout',()=>{req.destroy(); resolve({error:'timeout',time:Date.now()-t0})});
    req.end();
  });
}
const proxyFetch = u => fetchDirect('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u));

(async () => {
  const tests = [
    // 1. 深圳卫视官方（sz.tv.com.cn）
    { url:'https://livepull-tcms.sztv.com.cn/live/sz4Kpgm.m3u8', desc:'深圳卫视 4K 官方' },
    // 2. CNN / 境外（走 CloudFront）
    { url:'https://d2ugl2g2gz1giy.cloudfront.net/index.m3u8', desc:'CNN via CloudFront' },
    // 3. 凤凰 / CNA（可能走不同 CDN）
    // 4. yupptv / akamaized（印度 YuppTV 全球 CDN）
    { url:'https://d3dt6rg724ecr3.cloudfront.net/SuryaTv/SuryaTV-HDR10-IN-index.m3u8', desc:'CloudFront 印度台' },
    { url:'https://vg-zeefta.akamaized.net/ptnr-yupptv/title-wion/v1/master/611d79b11b77e2f571934fd80ca1413453772ac7/20c3c0d9-0256-43fe-bca6-70fdd490b957/main.m3u8', desc:'Akamai WION' },
    // 5. maria CDN (意大利)
    { url:'https://live.mariatvcdn.com/tvprato/2db0dd5674586686a867ec52c3aa8e06.sdp/index.m3u8', desc:'Maria CDN' },
    // 6. ipg / streamlock（可能全球可用）
    { url:'https://5f22d76e220e1.streamlock.net/rodrigotvbrusque.com.br/5d880199c902eb4a1e8df00d/playlist.m3u8', desc:'Streamlock 巴西' },
    // 7. CCTV 官方走代理 vs 直连对比
    { url:'http://liveop.cctv.cn/hls/CCTV1bee868714f04ea2af79947bb9b46fc3H/playlist.m3u8', desc:'CCTV-1 官方（对比）' },
    // 8. BTV 北京台官方 CDN
    { url:'http://player.cntv.cn/standard/live_HLSDRM20180606.swf?ChannelID=btv9&videoTVChannel=btv9', desc:'BTV9 官方' },
    // 9. 香港
    { url:'https://amg01868-amg01868c3-tvbanywhere-us-4491.playouts.now.amagi.tv/playlist/amg01868-tvbusa-tvbvietnam-tvbanywhereus/playlist.m3u8', desc:'TVB via Amagi' },
    // 10. 卫视（走 cn-tv / IPTV 不同出口）
    { url:'http://scgctvshow.sctv.com/hdlive/cctv1/1.m3u8', desc:'四川台' },
  ];

  console.log('=== 不同分发链路对比 ===\n');
  for(const t of tests){
    console.log(`[${t.desc}] ${t.url}`);
    const direct = await fetchDirect(t.url);
    console.log(`  直连: ${direct.status || direct.error} (${direct.time}ms) body=${direct.body?.length||0}`);
    const proxy = await proxyFetch(t.url);
    console.log(`  代理: ${proxy.status || proxy.error} (${proxy.time}ms) body=${proxy.body?.length||0}`);
    if(proxy.status === 200 && proxy.body && proxy.body.includes('#EXTM3U')){
      const body = proxy.body.toString('utf8');
      let segUrl = null;
      for(const line of body.split(/\r?\n/)){
        const l = line.trim();
        if(!l || l.startsWith('#')) continue;
        try { segUrl = new URL(l, t.url).href; } catch { segUrl = l; }
        break;
      }
      if(segUrl){
        const segRes = await proxyFetch(segUrl);
        console.log(`  seg: ${segRes.status || segRes.error} body=${segRes.body?.length||0}B`);
        if(segRes.body && segRes.body[0] === 0x47 && segRes.body.length > 5000){
          console.log(`  ✅ PASS: valid TS ${segRes.body.length}B`);
        }
      }
    } else if(proxy.body){
      console.log(`  body前100B: ${proxy.body.slice(0,100).toString('utf8')}`);
    }
    console.log('');
  }
})();

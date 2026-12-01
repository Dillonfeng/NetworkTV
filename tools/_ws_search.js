// 卫视源挖掘 + 严格 segment 验证
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');

// 启代理（复用 main.js，避免 ECONNREFUSED）
try { require('../main.js'); } catch(e) {}

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

function fetch(url, opts={}){
  return new Promise((resolve,reject)=>{
    const u = new URL(url);
    const lib = u.protocol==='https:' ? https : http;
    const req = lib.request({
      method:'GET', hostname:u.hostname, port:u.port||(u.protocol==='https:'?443:80),
      path:u.pathname+u.search, timeout:opts.timeout||6000,
      headers:{ 'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    }, res=>{
      const c=[]; const max=opts.maxLen||200*1024;
      res.on('data',d=>{c.push(d); if(Buffer.concat(c).length>max) req.destroy(); });
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(c),headers:res.headers}));
    });
    req.on('error',reject);
    req.on('timeout',()=>{req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}
const proxyFetch = (u, o={}) => fetch(`http://127.0.0.1:8321/proxy?u=${encodeURIComponent(u)}`, o);

// --- 加载 json ---
const jsonPath = path.join(__dirname, '..', '..', 'ESP32-S3', 'step1_sources', 'github_m3u8_all.json');
const all = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
console.log('total:', all.length);

// 卫视关键词
const wsKeywords = [
  '东方卫视','上海卫视','SMG','HunanTV','湖南卫视','芒果',
  'ZJTV','浙江卫视','浙江经视','Jiangsu','江苏卫视','荔枝',
  '北京卫视','BTV','广东卫视','GDTV','广东体育',
  '深圳卫视','SZTV','四川卫视','SCTV','山东卫视','SDTV',
  '安徽卫视','AHTV','福建卫视','东南卫视','山东体育',
  '天津卫视','重庆卫视','河北卫视','河南卫视','湖北卫视','湖北经视',
  '江西卫视','辽宁卫视','吉林卫视','黑龙江卫视','山西卫视','陕西卫视',
  '海南卫视','云南卫视','贵州卫视','新疆卫视','广西卫视','内蒙古卫视','宁夏卫视','青海卫视','西藏卫视',
  '凤凰','凤凰卫视','HKTVB','TVB','Jade','明珠台','ATV','亚洲电视',
  '民视','东森','HBO','Discovery','National Geographic','Fox News','CNN',
  'Bilibili','斗鱼','虎牙','YY直播','战旗','熊猫直播',
  '爱奇艺','优酷','腾讯视频','芒果TV','搜狐视频','乐视',
  'PPTV','pplive','新浪','网易','搜狐','凤凰'
];

function isBadIp(host){
  if(!host) return true;
  if(['107.150.60.122','204.12.241.18'].includes(host)) return true;
  const bad = ['183.','117.','129.','39.','115.','42.','218.','223.','224.','225.','61.','125.','202.','211.','219.','221.','240.','58.','212.','121.','222.','236.','237.','238.','239.','244.','245.','246.','247.','248.','249.','250.','251.','252.','253.','254.','255.'];
  for(const p of bad) if(host.startsWith(p)) return true;
  if(host.startsWith('10.') || host.startsWith('192.168.')) return true;
  const m = host.match(/^172\.(\d+)\./); if(m && m[1]>=16 && m[1]<=31) return true;
  return false;
}

function matchWSTV(name, url){
  const n = (name || '').toLowerCase();
  const u = (url || '').toLowerCase();
  const haystack = n + ' ' + u;
  for(const kw of wsKeywords){
    if(haystack.includes(kw.toLowerCase())) return true;
  }
  return false;
}

// 收集候选
const seen = new Set();
const candidates = [];
for(const e of all){
  const url = e.stream_url || '';
  if(!url.startsWith('http://') && !url.startsWith('https://')) continue;
  let host; try { host = new URL(url).hostname; } catch { continue; }
  if(isBadIp(host)) continue;
  if(!matchWSTV(e.name, url)) continue;
  const key = url;
  if(seen.has(key)) continue;
  seen.add(key);
  candidates.push({ name: e.name, url, origin: e.origin, kind: e.kind });
}

console.log('\n卫视候选总数:', candidates.length);
candidates.forEach((c,i) => console.log(`[${i}] ${c.name} -> ${c.url}`));

// --- 严格验证 ---
(async () => {
  // 确保代理起来
  for(let i=0;i<10;i++){
    try { await fetch(`http://127.0.0.1:8321/`, { timeout: 1000 }); break; } catch(e) { await sleep(500); }
  }
  
  const results = [];
  let passCount = 0;
  let failCount = 0;
  
  for(let i=0;i<candidates.length;i++){
    const c = candidates[i];
    let res;
    try { res = await proxyFetch(c.url, { timeout: 5000, maxLen: 200*1024 }); }
    catch(e){ failCount++; console.log(`[${i}] ❌ ${c.name} fetch fail: ${e.message}`); continue; }
    if(res.status !== 200){ failCount++; console.log(`[${i}] ❌ ${c.name} playlist HTTP ${res.status}`); continue; }
    
    let body = res.body.toString('utf8');
    if(!body.includes('#EXTM3U')){ failCount++; console.log(`[${i}] ❌ ${c.name} not m3u8`); continue; }
    
    // variant playlist → 下钻到子 playlist
    let baseUrl = c.url;
    if(body.includes('#EXT-X-STREAM-INF')){
      const lines = body.split(/\r?\n/);
      let childGot = false;
      for(let j=0;j<lines.length;j++){
        if(lines[j].trim().startsWith('#EXT-X-STREAM-INF')){
          const child = lines[j+1]?.trim();
          if(child){
            let childUrl; try { childUrl = new URL(child, c.url).href; } catch { childUrl = child; }
            try { res = await proxyFetch(childUrl, { timeout: 5000, maxLen: 200*1024 }); }
            catch(e) { continue; }
            if(res.status === 200){ body = res.body.toString('utf8'); baseUrl = childUrl; childGot = true; break; }
          }
        }
      }
      if(!childGot && !body.includes('#EXT-X-STREAM-INF')){} else { failCount++; console.log(`[${i}] ❌ ${c.name} variant child fail`); continue; }
    }
    
    // 拿第一个 segment
    let segUrl = null;
    for(const line of body.split(/\r?\n/)){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, baseUrl).href; } catch { segUrl = l; }
      break;
    }
    if(!segUrl){ failCount++; console.log(`[${i}] ❌ ${c.name} no segment`); continue; }
    
    let segRes;
    try { segRes = await proxyFetch(segUrl, { timeout: 5000, maxLen: 75*1024 }); }
    catch(e){ failCount++; console.log(`[${i}] ❌ ${c.name} seg fetch: ${e.message}`); continue; }
    if(segRes.status !== 200){ failCount++; console.log(`[${i}] ❌ ${c.name} seg HTTP ${segRes.status}`); continue; }
    if(segRes.body.length < 1024){ failCount++; console.log(`[${i}] ❌ ${c.name} seg too small: ${segRes.body.length}`); continue; }
    
    // 验证 TS header
    if(segRes.body[0] !== 0x47){ failCount++; console.log(`[${i}] ❌ ${c.name} not valid TS`); continue; }
    
    // 3 次重复验证（排除偶发）
    let stable = true;
    for(let k=0;k<2;k++){
      const nextSegUrl = segUrl.replace(/segment_\d+\.ts$/, `segment_${Math.floor(Math.random()*99999)}.ts`);
      try {
        const r = await proxyFetch(nextSegUrl, { timeout: 4000, maxLen: 50*1024 });
        if(r.status !== 200 || r.body.length < 1024) { stable = false; break; }
      } catch { stable = false; break; }
    }
    if(!stable){ failCount++; console.log(`[${i}] ❌ ${c.name} unstable (3/3 fail)`); continue; }
    
    passCount++;
    console.log(`[${i}] ✅ ${c.name} seg=${segRes.body.length}B stable=YES`);
    results.push({ ...c, segSize: segRes.body.length, segUrl, baseUrl });
  }
  
  console.log(`\n\n========== 通过汇总 (${passCount}/${passCount+failCount}) ==========`);
  results.forEach(r => console.log(`✅ ${r.name} -> ${r.url} (seg ${r.segSize}B)`));
  fs.writeFileSync(path.join(__dirname, '_ws_results.json'), JSON.stringify(results, null, 2));
  console.log('\n结果已存 _ws_results.json');
})();

// 扩大范围搜索：搜整个 json 里 stream_url 含 cctv + 非内网 IP 的所有条目
const fs = require('fs');
const path = require('path');
const http = require('http');
const { URL } = require('url');

// 确保代理起来
try { require('../main.js'); } catch(e) {}

const jsonPath = path.join(__dirname, '..', '..', 'ESP32-S3', 'step1_sources', 'github_m3u8_all.json');
const all = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
console.log('total:', all.length);

function httpGet(targetUrl, opts={}){
  return new Promise((resolve,reject)=>{
    const u = new URL(targetUrl);
    const req = http.request({
      method: 'GET', hostname: u.hostname, port: u.port || 80,
      path: u.pathname + u.search, timeout: opts.timeout || 5000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    }, res => {
      const chunks = []; const maxLen = opts.maxLen || 150*1024;
      res.on('data', c => { chunks.push(c); if(Buffer.concat(chunks).length > maxLen) req.destroy(); });
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}
const proxyFetch = (u, o={}) => httpGet(`http://127.0.0.1:8321/proxy?u=${encodeURIComponent(u)}`, o);

function isBadIp(host){
  if(!host) return true;
  if(['107.150.60.122'].includes(host)) return true;
  const bad = ['183.','117.','129.','39.','115.','42.','218.','223.','224.','225.','61.','125.','202.','211.','219.','221.','240.','58.','212.','121.','222.','236.','237.','238.','239.','244.','245.','246.','247.','248.','249.','250.','251.','252.','253.','254.','255.'];
  for(const p of bad) if(host.startsWith(p)) return true;
  if(host.startsWith('10.') || host.startsWith('192.168.')) return true;
  const m = host.match(/^172\.(\d+)\./); if(m && m[1]>=16 && m[1]<=31) return true;
  return false;
}

// 搜所有 stream_url 含 cctv 的
const cctvEntries = all.filter(e => {
  const u = e.stream_url || '';
  if(!u.includes('cctv')) return false;
  if(!u.startsWith('http://') && !u.startsWith('https://')) return false;
  let host; try { host = new URL(u).hostname; } catch { return false; }
  if(isBadIp(host)) return false;
  return true;
});

// 去重 URL
const seen = new Set();
const uniq = cctvEntries.filter(e => { if(seen.has(e.stream_url)) return false; seen.add(e.stream_url); return true; });

console.log('cctv候选:', uniq.length);
uniq.forEach((e,i) => console.log(`[${i}] ${e.name} -> ${e.stream_url}`));

// 批量验证（宽松版本：拉 playlist + 看 segment 能不能拉到）
(async () => {
  const results = [];
  for(let i=0;i<uniq.length;i++){
    const e = uniq[i];
    const url = e.stream_url;
    let res;
    try { res = await proxyFetch(url, { timeout: 4000, maxLen: 200*1024 }); }
    catch(err){ console.log(`[${i}] ❌ playlist fetch: ${err.message}`); continue; }
    if(res.status !== 200){ console.log(`[${i}] ❌ playlist HTTP ${res.status}`); continue; }
    const body = res.body.toString('utf8');
    if(!body.includes('#EXTM3U')){ console.log(`[${i}] ❌ not m3u8`); continue; }
    // 拿第一个 segment
    let segUrl = null;
    const lines = body.split(/\r?\n/);
    for(const line of lines){
      const l = line.trim();
      if(!l || l.startsWith('#')) continue;
      try { segUrl = new URL(l, url).href; } catch { segUrl = l; }
      break;
    }
    if(!segUrl){ console.log(`[${i}] ❌ no segment`); continue; }
    let segRes;
    try { segRes = await proxyFetch(segUrl, { timeout: 4000, maxLen: 50*1024 }); }
    catch(err){ console.log(`[${i}] ❌ seg fetch: ${err.message}`); continue; }
    if(segRes.status !== 200){ console.log(`[${i}] ❌ seg HTTP ${segRes.status}`); continue; }
    if(segRes.body.length < 1024){ console.log(`[${i}] ❌ seg too small: ${segRes.body.length}`); continue; }
    console.log(`[${i}] ✅ ${e.name} seg=${segRes.body.length}B`);
    results.push({ name: e.name, url, segSize: segRes.body.length, segUrl });
  }
  console.log('\n\n========== 通过汇总 ==========');
  results.forEach(r => console.log(`✅ ${r.name} -> ${r.url} (seg ${r.segSize}B)`));
  fs.writeFileSync(path.join(__dirname, '_verify_results2.json'), JSON.stringify(results, null, 2));
})();

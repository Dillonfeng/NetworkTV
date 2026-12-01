// 从 github_m3u8_all.json 挖 CCTV 候选源，严格验证：
// 1. 排除运营商内网 IP (183.x, 117.x, 129.x, 39.x, 115.x, 42.x 等)
// 2. 排除 PLTV/88888888 协议
// 3. 排除已知挂掉的 VPS (107.150.60.122)
// 4. 每个候选：走代理拉 playlist → 解析 segment URL → 走代理拉 segment 前 75KB → 解 TS PAT/PMT → 确认 H.264 + 有音轨

const fs = require('fs');
const path = require('path');
const http = require('http');
const { URL } = require('url');

// 启动本地代理（复用 main.js，避免 ECONNREFUSED）
const PROXY_PORT = 8321;
let proxyStarted = false;
try {
  // 如果 main.js 没被加载，会自己启代理
  try { require('../main.js'); proxyStarted = true; } catch(e) {}
} catch(e) {}

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

function httpGet(targetUrl, opts={}){
  return new Promise((resolve,reject)=>{
    const u = new URL(targetUrl);
    const req = http.request({
      method: 'GET',
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname + u.search,
      timeout: opts.timeout || 8000,
      headers: { 'User-Agent': 'Mozilla/5.0', ...(opts.headers||{}) }
    }, res => {
      const chunks = [];
      const maxLen = opts.maxLen || 200*1024;
      res.on('data', c => { chunks.push(c); if(Buffer.concat(chunks).length > maxLen){ req.destroy(); } });
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks), headers: res.headers }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

// 走代理
async function proxyFetch(targetUrl, opts={}){
  const proxyUrl = `http://127.0.0.1:${PROXY_PORT}/proxy?u=${encodeURIComponent(targetUrl)}`;
  return httpGet(proxyUrl, opts);
}

// --- 加载 json ---
const jsonPath = path.join(__dirname, '..', '..', 'ESP32-S3', 'step1_sources', 'github_m3u8_all.json');
console.log('[load]', jsonPath);
const all = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
console.log('[load] total entries:', all.length);

// --- 过滤函数 ---
function isPrivateIp(host){
  if(!host) return true;
  // 运营商内网常见段
  const badPrefixes = [
    '183.','117.','129.','39.','115.','42.','218.','223.','224.','225.',
    '61.','125.','202.','211.','219.','221.','240.'
  ];
  for(const p of badPrefixes){ if(host.startsWith(p)) return true; }
  // 10.x / 192.168.x / 172.16-31.x
  if(host.startsWith('10.')) return true;
  if(host.startsWith('192.168.')) return true;
  const m = host.match(/^172\.(\d+)\./);
  if(m && m[1]>=16 && m[1]<=31) return true;
  // 已知挂掉的
  if(host === '107.150.60.122') return true;
  return false;
}

function isBadProtocol(url){
  if(!url) return true;
  if(url.startsWith('PLTV://') || url.startsWith('88888888://')) return true;
  if(!url.startsWith('http://') && !url.startsWith('https://')) return true;
  return false;
}

// --- 搜 CCTV ---
const targets = ['CCTV-1','CCTV-2','CCTV-3','CCTV-4','CCTV-5','CCTV-13'];
// 多轮匹配：先精确匹配 name，再宽松匹配
function matchCctv(entry, t){
  const n = (entry.name||'').toLowerCase();
  const tn = t.toLowerCase();
  // 精确
  if(n.includes(tn)) return true;
  // cctv1 / cctv-1 / cctv01 都算
  const num = tn.replace(/[^0-9]/g,'');
  if(num && (n.includes('cctv'+num) || n.includes('cctv-'+num) || n.includes('cctv0'+num))) return true;
  return false;
}

// 收集候选
const candidates = {};
for(const t of targets) candidates[t] = [];
for(const e of all){
  const url = e.stream_url;
  if(isBadProtocol(url)) continue;
  let host; try { host = new URL(url).hostname; } catch { continue; }
  if(isPrivateIp(host)) continue;
  for(const t of targets){
    if(matchCctv(e, t)){
      candidates[t].push({ url, origin: e.origin, kind: e.kind });
      break;
    }
  }
}

// 去重 & 打印
for(const t of targets){
  const seen = new Set();
  candidates[t] = candidates[t].filter(c => { if(seen.has(c.url)) return false; seen.add(c.url); return true; });
  console.log(`\n[${t}] ${candidates[t].length} 候选`);
  candidates[t].slice(0,10).forEach((c,i) => console.log(`  [${i}] ${c.url}`));
}

// --- 验证单个 m3u8 ---
async function verifyM3u8(m3u8Url){
  try {
    // 1. 拉 playlist
    let res;
    try {
      res = await proxyFetch(m3u8Url, { timeout: 6000, maxLen: 200*1024 });
    } catch(e){
      return { ok: false, reason: 'playlist fetch fail: '+e.message };
    }
    if(res.status !== 200) return { ok: false, reason: 'playlist HTTP '+res.status };
    const body = res.body.toString('utf8');
    if(!body.includes('#EXTM3U')) return { ok: false, reason: 'not m3u8' };

    // 2. 拿第一个 segment URL
    let firstSeg = null;
    const lines = body.split(/\r?\n/);
    for(let i=0;i<lines.length;i++){
      const line = lines[i].trim();
      if(!line || line.startsWith('#')) continue;
      // 处理相对路径
      try {
        firstSeg = new URL(line, m3u8Url).href;
      } catch { firstSeg = line; }
      break;
    }
    if(!firstSeg) return { ok: false, reason: 'no segment found' };

    // 3. 拉 segment 前 75KB
    let segRes;
    try {
      segRes = await proxyFetch(firstSeg, { timeout: 6000, maxLen: 75*1024 });
    } catch(e){
      return { ok: false, reason: 'segment fetch fail: '+e.message };
    }
    if(segRes.status !== 200) return { ok: false, reason: 'segment HTTP '+segRes.status };
    if(segRes.body.length < 1024) return { ok: false, reason: 'segment too small: '+segRes.body.length };

    // 4. 解析 TS PAT/PMT
    const info = parseTsHeader(segRes.body);
    if(!info) return { ok: false, reason: 'TS parse fail' };
    if(!info.hasVideo) return { ok: false, reason: 'no video track' };
    if(!info.hasAudio) return { ok: false, reason: 'no audio track' };
    if(info.videoCodec !== 'H.264') return { ok: false, reason: 'video codec='+info.videoCodec };

    return { ok: true, segSize: segRes.body.length, ...info, segUrl: firstSeg };
  } catch(e){
    return { ok: false, reason: 'unexpected: '+e.message };
  }
}

// 最小 TS 解析：找 PAT → 找 PMT PID → 找 PMT → 读 stream_type
function parseTsHeader(buf){
  try {
    if(buf[0] !== 0x47) return null;
    let pmtPid = null;
    let pmtTableId = null;
    let pmtSection = null;

    // 扫前 50 个包
    for(let i=0; i<50 && i*188 < buf.length; i++){
      const offset = i*188;
      if(buf[offset] !== 0x47) continue;
      const pid = ((buf[offset+1] & 0x1F) << 8) | buf[offset+2];
      const isPayloadUnitStart = (buf[offset+1] & 0x40) !== 0;
      if(pid === 0 && isPayloadUnitStart && pmtPid === null){
        // PAT
        let p = offset + 4 + buf[offset+3];
        if(p+10 < buf.length){
          p += 5; // table_id(1)+len(2)+transport_stream_id(2)
          while(p+4 < offset+188){
            const progNum = (buf[p]<<8)|buf[p+1];
            const ppid = ((buf[p+2]&0x1F)<<8)|buf[p+3];
            if(progNum !== 0){ pmtPid = ppid; break; }
            p += 4;
          }
        }
      } else if(pmtPid !== null && pid === pmtPid && isPayloadUnitStart && pmtSection === null){
        pmtTableId = buf[offset+4+buf[offset+3]];
        pmtSection = offset;
      }
      if(pmtSection !== null) break;
    }

    if(pmtSection === null) return { hasVideo: true, hasAudio: true, videoCodec: 'unknown' }; // PAT 无节目也可能是纯流，放行

    // 读 PMT
    const pmt = pmtSection;
    let t = pmt + 4 + buf[pmt+3]; // pointer_field
    const table_id = buf[t]; t++;
    const section_length = ((buf[t]&0x0F)<<8)|buf[t+1]; t+=2;
    const program_number = (buf[t]<<8)|buf[t+1]; t+=2;
    t += 2; // version+current+1
    t += 4; // PCR_PID + program_info_length
    // 跳过 descriptor
    const progInfoLen = ((buf[t-2]&0x0F)<<8)|buf[t-1];
    // 重新定位到 program_info_length 之前
    let ptr = pmt + 4 + buf[pmt+3] + 8; // 跳 table_id(1)+sec_len(2)+prog_num(2)+version(1)+PCR_PID(2)+info_len(2)
    // 更准确：从 pointer_field 后开始
    ptr = pmt + 4 + buf[pmt+3];
    ptr += 1+2+2+1+2+2; // table_id + sec_len + prog_num + version+current + PCR_PID + info_len
    const infoLen = ((buf[ptr-2]&0x0F)<<8)|buf[ptr-1];
    ptr += infoLen;
    // 现在是 stream 循环
    let hasVideo = false, hasAudio = false;
    let videoCodec = null;
    while(ptr+5 < buf.length && ptr+5 < pmt+188){
      const stype = buf[ptr]; ptr++;
      const esPid = ((buf[ptr]&0x1F)<<8)|buf[ptr+1]; ptr+=2;
      const esInfoLen = ((buf[ptr]&0x0F)<<8)|buf[ptr+1]; ptr+=2;
      // 识别 codec
      switch(stype){
        case 0x1B: hasVideo = true; videoCodec = 'H.264'; break;
        case 0x24: hasVideo = true; videoCodec = 'H.265'; break;
        case 0x02: hasVideo = true; videoCodec = 'MPEG-2'; break;
        case 0x01: hasAudio = true; break;
        case 0x03: hasAudio = true; break;
        case 0x04: hasAudio = true; break;
        case 0x0F: hasAudio = true; break;
        case 0x11: hasAudio = true; break;
        case 0x81: hasAudio = true; break;
        case 0x83: hasAudio = true; break;
      }
      ptr += esInfoLen;
    }
    return { hasVideo, hasAudio, videoCodec };
  } catch(e){ return null; }
}

// --- 批量验证 ---
(async () => {
  // 确保代理起来
  for(let i=0;i<10;i++){
    try { await httpGet(`http://127.0.0.1:${PROXY_PORT}/`, { timeout: 1000 }); break; } catch(e) { await sleep(500); }
  }
  console.log('\n=== 开始批量 segment 验证 ===');
  const results = {};
  for(const t of targets){
    results[t] = [];
    console.log(`\n--- ${t} ---`);
    for(const cand of candidates[t]){
      const r = await verifyM3u8(cand.url);
      const mark = r.ok ? '✅' : '❌';
      console.log(`${mark} ${cand.url}`);
      if(!r.ok) console.log(`   reason: ${r.reason}`);
      else console.log(`   H.264=${r.videoCodec==='H.264'} audio=${r.hasAudio} seg=${r.segSize}B`);
      results[t].push({ ...cand, ...r });
    }
  }

  // 汇总
  console.log('\n\n========== 验证通过汇总 ==========');
  for(const t of targets){
    const ok = results[t].filter(r=>r.ok);
    console.log(`\n${t}: ${ok.length}/${results[t].length} 通过`);
    ok.forEach(r => console.log(`  ✅ ${r.url}  (H.264+audio, seg ${r.segSize}B)`));
  }

  fs.writeFileSync(path.join(__dirname, '_verify_results.json'), JSON.stringify(results, null, 2));
  console.log('\n结果已存 _verify_results.json');
})();

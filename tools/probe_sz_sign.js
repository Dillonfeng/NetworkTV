// 深圳广电完整签名链路复现（基于 LSDPlayer.js 源码）
const https = require('https');
const { execFile } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');

// ============ 频道配置 ============
const LIVE_IDS = {
  '都市':     { id: 'ZwxzUXr', q: '500' },
  '电视剧':   { id: '4azbkoY',  q: '500' },
  '少儿':     { id: '1SIQj6s',  q: '500' },
  '卫视':     { id: 'AxeFRth',  q: '500' },
  '卫视4K':   { id: 'R77mK1v',  q: '500' },
  '宜和购物': { id: 'BJ5u5k2',  q: '500' },
};
const SECRET_Z_STR = 'MzQ=';  // Z(SECRET_Z_STR) 作为 token 拼接的密钥
const SERVER = 'https://sztv-live.sztv.com.cn';

function md5(s) { return crypto.createHash('md5').update(s).digest('hex'); }
function b64decode(s) { return Buffer.from(s, 'base64').toString('binary'); }

// ============ Z 函数：自定义 Base64 解码 ============
function Z(a) {
  // 反转 + 重排 + 标准 Base64 解码
  var b = a.length - Math.floor(a.length / 2);
  a = a.substr(b) + a.substr(0, b);
  var reversed = a.split('').reverse().join('');
  try { return b64decode(reversed); } catch (e) { return ''; }
}

// ============ 解码关键常量 ============
const CONSTS = {
  wc:   Z('wc=='),
  wa:   Z('wa=='),
  p1:   Z('0e9l'),  // 占位符1
  p2:   Z('0e9t'),  // 占位符2
  p3:   Z('1e9B'),  // 占位符3
  p4:   Z('3e9R'),  // 占位符4
  tpl:  Z('1e9t0e9R3e9B'),  // 模板字符串
  key2: Z('ygWZiZTOnlTby1Ga2AnNwZzdvpWZ==wNnlHe6BDcilzd5tWNxR2Yl52a'),  // H.k
  tokenSecret: Z(SECRET_Z_STR),  // Z("MzQ=")
};
console.log('=== 解码常量 ===');
console.log(JSON.stringify(CONSTS, null, 2));

// ============ Step 1: 调 API 拿加密 key ============
function getEncryptedKey(liveId) {
  return new Promise((res, rej) => {
    const t = Math.floor(Date.now() / 1000);
    const token = md5(t + liveId + CONSTS.tokenSecret);
    const url = `https://hls-api.sztv.com.cn/getCutvHlsLiveKey?t=${t}&id=${liveId}&token=${token}&at=1`;
    console.log(`  API req: ${url.slice(0, 120)}...`);
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Referer': 'https://www.sztv.com.cn/' } }, r => {
      let d = ''; r.on('data', c => d += c);
      r.on('end', () => {
        console.log(`  API raw: ${JSON.stringify(d).slice(0, 200)}`);
        // API 返回可能是带引号的 JSON 字符串也可能是裸的
        let encrypted = d.trim();
        try { encrypted = JSON.parse(encrypted); } catch(e) {}
        const decrypted = Z(encrypted);
        console.log(`  Z(encrypted) = ${JSON.stringify(decrypted).slice(0, 150)}`);
        res({ encrypted, decrypted });
      });
    }).on('error', rej);
  });
}

// ============ Step 2: 构建签名 URL（ba 函数复现）============
function ba(baseUrl, relPath, decryptedKey) {
  // ba(a, b): a=baseUrl, b=relative path like /ZwxzUXr/500/d1ujwsz.m3u8
  // t = Math.floor((Date.now() + 72h) / 1000).toString(16)
  const t = Math.floor((Date.now() + 72 * 3600 * 1000) / 1000).toString(16);
  // 模板 = CONSTS.tpl (经 Z 解码后)
  // 替换值 = [H.i=undefined, H.k=decryptedKey, b=relPath, t=t]
  // 先验证 tpl 是什么
  console.log(`  ba: tpl=${JSON.stringify(CONSTS.tpl).slice(0,200)}`);
  // 试模板替换（按占位符顺序 p1 p2 p3 p4）
  let signSrc = CONSTS.tpl;
  const vals = [CONSTS.key2, decryptedKey, relPath, t];  // [H.k, API返回key, relPath, hex_t]
  console.log(`  ba: vals=${vals.map(v=>JSON.stringify(v).slice(0,50)).join(', ')}`);
  // 假设模板是 {P1}{P2}{P3}{P4} 式
  signSrc = signSrc.replace(CONSTS.p1, vals[0]);
  signSrc = signSrc.replace(CONSTS.p2, vals[1]);
  signSrc = signSrc.replace(CONSTS.p3, vals[2]);
  signSrc = signSrc.replace(CONSTS.p4, vals[3]);
  console.log(`  ba: signSrc=${JSON.stringify(signSrc).slice(0, 200)}`);
  const sign = md5(signSrc);
  return `${baseUrl}?sign=${sign}&t=${t}`;
}

function buildM3u8(liveId, quality, decryptedKey) {
  const relPath = `/${liveId}/${quality}/${decryptedKey}.m3u8`;
  const baseUrl = `https://sztv-live.sztv.com.cn${relPath}`;
  return ba(baseUrl, relPath, decryptedKey);
}

// ============ Step 3: 拉 m3u8 验证 ============
function fetchHls(url) {
  return new Promise(res => {
    console.log(`  fetch: ${url.slice(0, 150)}...`);
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Referer': 'https://www.sztv.com.cn/' } }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => {
        console.log(`  HLS: ${r.statusCode} len=${d.length} body=${d.slice(0, 200).replace(/\n/g, '|')}`);
        res(r.statusCode === 200 && d.includes('#EXTM3U'));
      });
    }).on('error', e => { console.log(`  HLS ERR: ${e.message}`); res(false); });
  });
}

// ============ Step 4: ffmpeg 验规格 ============
function ffmpegProbe(name, url) {
  return new Promise(res => {
    const args = ['-hide_banner', '-analyzeduration', '2M', '-probesize', '2M',
      '-user_agent', 'Mozilla/5.0',
      '-headers', 'Referer: https://www.sztv.com.cn/\r\nAccept: */*\r\n',
      '-i', url, '-t', '10', '-f', 'null', '-'];
    execFile(FF, args, { timeout: 30000, maxBuffer: 1 << 21 }, (e, so, se) => {
      const s = String(se || '');
      const v = /Stream #\d+:\d+.*?: Video: ([^\n]+)/.exec(s);
      const a = /Audio: (mp2|aac|ac3|mp3)/.exec(s);
      const sp = /speed=([\d.]+)x/.exec(s);
      const sz = /video:(\d+)kB/.exec(s);
      const r = /(\d{3,5})x(\d{3,5})/.exec(v ? v[1] : '');
      if (!v) {
        console.log(`  ffmpeg FAIL ${name}: ${String(e?.message || s.slice(0, 400))}`);
      } else {
        console.log(`  ffmpeg OK  ${name} ${r ? r[1] + 'x' + r[2] : '?'} ${v[1].split(',')[0]} audio=${a ? a[1] : 'none'} speed=${sp ? sp[1] : '?'}x video=${sz ? sz[1] : '?'}kB`);
      }
      res();
    });
  });
}

// ============ 主流程 ============
(async () => {
  const names = ['都市', '电视剧', '少儿'];
  for (const name of names) {
    const cfg = LIVE_IDS[name];
    console.log(`\n====== ${name} (liveId=${cfg.id}) ======`);
    try {
      const { decrypted } = await getEncryptedKey(cfg.id);
      const m3u8 = buildM3u8(cfg.id, cfg.q, decrypted);
      const ok = await fetchHls(m3u8);
      if (ok) await ffmpegProbe(name, m3u8);
      else console.log('  m3u8 fetch failed, skipping ffmpeg');
    } catch (e) {
      console.log(`  ERR: ${e.message}`);
    }
  }
})();

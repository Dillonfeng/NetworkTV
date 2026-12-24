// 解包 APK（zip），在 dex/资源里搜接口域名与直播相关字符串
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const APK = process.argv[2];
const OUT = process.argv[3];

fs.mkdirSync(OUT, { recursive: true });
// 用 PowerShell 的 Expand-Archive 解 zip（apk 就是 zip）
try {
  execFileSync('powershell', ['-NoProfile', '-Command',
    'Expand-Archive -Path "' + APK + '" -DestinationPath "' + OUT + '" -Force'], { stdio: 'pipe', timeout: 240000 });
  console.log('解包完成');
} catch (e) {
  console.log('解包失败:', String(e.message).slice(0, 200));
}
function walk(dir, acc) {
  acc = acc || [];
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}
const files = walk(OUT);
console.log('文件数', files.length);
const big = files.filter((f) => /\.(dex|xml|json|js)$/i.test(f) || fs.statSync(f).size > 100000);
console.log('候选', big.length);
// 关键词搜索（二进制安全）
const KW = ['tenma', 'm3u8', 'live', 'stream', 'hls', 'channel', 'tenmaventures', 'rongmei', 'bjhr'];
const hits = new Map();
for (const f of big) {
  let buf;
  try { buf = fs.readFileSync(f); } catch (e) { continue; }
  const s = buf.toString('latin1');
  for (const k of KW) {
    let i = s.indexOf(k);
    let n = 0;
    while (i >= 0 && n < 12) {
      // 抓取前后可读片段
      const seg = s.slice(Math.max(0, i - 90), i + 130).replace(/[^\x20-\x7e]/g, ' ');
      if (/https?:\/\/|[a-z0-9]+\.[a-z]{2,}\//i.test(seg)) {
        const key = seg.slice(0, 180);
        if (!hits.has(key)) hits.set(key, { file: path.basename(f), kw: k });
      }
      i = s.indexOf(k, i + 1);
      n++;
    }
  }
}
console.log('=== 含域名的片段(' + hits.size + ') ===');
[...hits.entries()].slice(0, 60).forEach(([seg, meta]) => console.log('[' + meta.file + '|' + meta.kw + ']', seg.trim().slice(0, 150)));

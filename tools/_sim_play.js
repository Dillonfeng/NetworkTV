// 模拟连续播放：通过本地代理连续拉分片 60 秒，检测是否掉队
const http = require('http');
const { URL } = require('url');

try { require('../main.js'); } catch (e) { console.log('代理启动: ' + e.message); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function get(url, timeout) {
  return new Promise((resolve) => {
    const x = new URL(url);
    const t0 = Date.now();
    const r = http.request({
      method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
      timeout: timeout || 20000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
    }, (msg) => {
      const c = []; let n = 0;
      msg.on('data', d => { n += d.length; c.push(d); });
      msg.on('end', () => resolve({ status: msg.statusCode, size: n, ms: Date.now() - t0 }));
    });
    r.on('error', e => resolve({ error: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}

const SRC = process.argv[2] || 'http://192.151.150.154/live/cctv3hd.m3u8';
const TARGET_SEC = 60;

(async () => {
  // 等代理就绪
  for (let i = 0; i < 20; i++) {
    const probe = await get('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent('http://127.0.0.1:1/x'), 2000);
    if (!probe.error || probe.error.indexOf('ECONNREFUSED') < 0) break;
    await sleep(300);
  }
  console.log('模拟播放源: ' + SRC);
  const px = 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(SRC);
  const t0 = Date.now();
  let contentSec = 0, totalBytes = 0, fails = 0, segN = 0;
  const seen = new Set();

  while (contentSec < TARGET_SEC) {
    const man = await get(px, 15000);
    if (man.error || man.status !== 200) { console.log('  playlist 失败: ' + (man.error || man.status)); fails++; if (fails >= 8) break; await new Promise(r => setTimeout(r, 1000)); continue; }
    // 重新取 playlist 内容（需要 body）—— 改用原始请求拿文本
    const text = await new Promise((resolve) => {
      const x = new URL(px);
      const r = http.request({ hostname: x.hostname, port: x.port, path: x.pathname + x.search, timeout: 15000 }, (msg) => {
        let s = ''; msg.on('data', d => s += d); msg.on('end', () => resolve(s));
      });
      r.on('error', () => resolve('')); r.on('timeout', () => { r.destroy(); resolve(''); }); r.end();
    });
    const lines = text.split(/\r?\n/);
    const segs = [];
    let dur = 0;
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
      if (!t || t[0] === '#') continue;
      let su; try { su = new URL(t, px).href; } catch (e) { su = t; }
      segs.push({ u: su, dur }); dur = 0;
    }
    // 拉最新的分片（未拉过的）
    const fresh = segs.filter(s => !seen.has(s.u));
    if (!fresh.length) { await new Promise(r => setTimeout(r, 2000)); continue; }
    const pick = fresh[fresh.length - 1];
    const r = await get(pick.u, 25000);
    if (r.error || r.status !== 200) { console.log('  seg 失败: ' + (r.error || r.status)); fails++; await new Promise(r => setTimeout(r, 1000)); continue; }
    seen.add(pick.u);
    segN++; contentSec += pick.dur; totalBytes += r.size;
    const elapsed = (Date.now() - t0) / 1000;
    const ratio = contentSec / Math.max(1, elapsed);
    console.log('  seg' + segN + '  ' + (r.size / 1024).toFixed(0) + 'KB  ' + r.ms + 'ms  +' + pick.dur.toFixed(1) + 's 累计内容=' + contentSec.toFixed(1) + 's 耗时=' + elapsed.toFixed(1) + 's 实时倍数=' + ratio.toFixed(2) + 'x');
    if (elapsed > contentSec + 40) { console.log('  ⚠️ 严重掉队，中止'); break; }
  }
  const elapsed = (Date.now() - t0) / 1000;
  console.log('\n===== 结果 =====');
  console.log('内容时长=' + contentSec.toFixed(1) + 's  实际耗时=' + elapsed.toFixed(1) + 's  实时倍数=' + (contentSec / elapsed).toFixed(2) + 'x  失败=' + fails + '  总流量=' + (totalBytes / 1048576).toFixed(1) + 'MB');
  console.log(contentSec / elapsed >= 1.05 ? '✅ 可以连续播放（有缓冲余量）' : '❌ 供不上速，会卡');
})();

const fs = require('fs');
const dir = 'G:/Home PC/NetworkTV/data/';
const files = ['_src_CNTV-V4.m3u','_src_IPTV-V4.m3u','_src_bc4.m3u','_src_b2og-cn.m3u','_src_hacks-ws.m3u'];
const targets = ['辽宁','河南','湖北','东南','海南','农林','海峡','兵团','三沙','大湾区','宁夏'];
for (const f of files) {
  let raw;
  try { raw = fs.readFileSync(dir + f, 'utf8'); } catch(e){ console.log('NO', f); continue; }
  const lines = raw.split(/\r?\n/);
  console.log('\n===== ' + f + ' (' + lines.length + ' lines) =====');
  let meta = null;
  for (const ln of lines) {
    if (ln.startsWith('#EXTINF')) { meta = ln; continue; }
    if (ln.startsWith('#') || !ln.trim()) { meta = null; continue; }
    if (meta) {
      const hit = targets.find(t => meta.includes(t));
      if (hit) console.log(`[${hit}] ${meta.slice(0,80)} || ${ln.trim()}`);
      meta = null;
    }
  }
}

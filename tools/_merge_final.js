// 合并 v1/v2 源表：v2 有连续实测的优先，缺失用 v1 补足；CCTV-3 用实测最优的 198.204
const fs = require('fs');
const v1 = JSON.parse(fs.readFileSync('tools/_cctv_multisrc.json', 'utf8'));
const v2 = fs.readFileSync('tools/_cctv_multisrc_v2.json', 'utf8');
const V2 = JSON.parse(v2);

const ALL = ['CCTV-1','CCTV-2','CCTV-3','CCTV-4','CCTV-5','CCTV-5+','CCTV-6','CCTV-7','CCTV-8','CCTV-9',
  'CCTV-10','CCTV-11','CCTV-12','CCTV-13','CCTV-14','CCTV-15','CCTV-16','CCTV-17'];

const final = {};
for (const ch of ALL) {
  const list = [];
  const seen = new Set();
  const push = (u, ratio, res) => {
    if (!u || seen.has(u)) return;
    seen.add(u); list.push({ url: u, ratio, res: res || '720p' });
  };
  // v2 优先（按实测余量）
  for (const s of (V2[ch] || [])) push(s.url, s.ratio, s.res);
  // v1 补足到至少 2 个
  for (const s of (v1[ch] || [])) { if (list.length >= 3) break; push(s.url, s.ratio, s.res); }
  // CCTV-3 特殊：198.204 连续实测 1.23x，优于 192.151 的 0.92x，排第一
  if (ch === 'CCTV-3') {
    const idx = list.findIndex(x => x.url.indexOf('198.204.228.26') >= 0);
    if (idx > 0) { const [x] = list.splice(idx, 1); list.unshift(x); }
  }
  final[ch] = list;
  console.log(ch + '  (' + list.length + ' 源)');
  list.forEach((x, i) => console.log('   #' + (i + 1) + ' ' + x.ratio + 'x ' + x.url));
}
fs.writeFileSync('tools/_cctv_multisrc_final.json', JSON.stringify(final, null, 2));
console.log('\n已写 tools/_cctv_multisrc_final.json');

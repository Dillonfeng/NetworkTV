// 从已验证结果里为每台生成 top3 源（按 ratio 排序，去重 host）
const fs = require('fs');
const good = JSON.parse(fs.readFileSync('tools/_vps_verified.json', 'utf8'));
const map = {
  cctv1hd: 'CCTV-1', cctv2hd: 'CCTV-2', cctv3hd: 'CCTV-3', cctv4hd: 'CCTV-4', cctv5hd: 'CCTV-5',
  cctv5p: 'CCTV-5+', cctv6hd: 'CCTV-6', cctv7hd: 'CCTV-7', cctv8hd: 'CCTV-8', cctv9hd: 'CCTV-9',
  cctv10hd: 'CCTV-10', cctv11hd: 'CCTV-11', cctv12hd: 'CCTV-12', cctv13hd: 'CCTV-13',
  cctv14hd: 'CCTV-14', cctv15hd: 'CCTV-15', cctv16hd: 'CCTV-16', cctv17hd: 'CCTV-17'
};
const byCh = {};
for (const g of good) {
  const n = map[g.c];
  if (!n) continue;
  (byCh[n] = byCh[n] || []).push(g);
}
const out = {};
const order = ['CCTV-1','CCTV-2','CCTV-3','CCTV-4','CCTV-5','CCTV-5+','CCTV-6','CCTV-7','CCTV-8','CCTV-9',
  'CCTV-10','CCTV-11','CCTV-12','CCTV-13','CCTV-14','CCTV-15','CCTV-16','CCTV-17'];
for (const n of order) {
  const list = (byCh[n] || []).sort((a, b) => b.ratio - a.ratio);
  const picked = [];
  const usedHosts = new Set();
  // 先按 ratio 取不同 host 的
  for (const g of list) {
    if (picked.length >= 3) break;
    if (usedHosts.has(g.h)) continue;
    usedHosts.add(g.h); picked.push(g);
  }
  // 不足 3 个则补同 host
  for (const g of list) {
    if (picked.length >= 3) break;
    if (!picked.includes(g)) picked.push(g);
  }
  out[n] = picked.map(g => ({ url: g.url, ratio: g.ratio, res: g.res, host: g.h }));
  console.log(n + ':');
  out[n].forEach((p, i) => console.log('   #' + (i + 1) + ' ' + p.ratio + 'x ' + p.res + ' ' + p.url));
}
fs.writeFileSync('tools/_cctv_multisrc.json', JSON.stringify(out, null, 2));
console.log('\n已写 tools/_cctv_multisrc.json');

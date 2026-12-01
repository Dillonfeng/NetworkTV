// 统计 github_m3u8_all.json 里的 CCTV 候选
const fs = require('fs');
const p = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const all = JSON.parse(fs.readFileSync(p, 'utf8'));
console.log('总条数:', all.length);
const cctv = all.filter(e => /cctv|央视|中央/i.test((e.name || '') + ' ' + (e.stream_url || '')) && /^https?:\/\//.test(e.stream_url || ''));
console.log('CCTV 相关候选:', cctv.length);
const c3 = cctv.filter(e => /cctv[\s\-_]?3(?!\d)|央视.{0,3}三|中央.{0,3}三套/i.test(e.name || ''));
console.log('CCTV-3 专项候选:', c3.length);
const hosts = {};
cctv.forEach(e => { try { const h = new URL(e.stream_url).hostname; hosts[h] = (hosts[h] || 0) + 1; } catch (x) {} });
const top = Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 20);
console.log('\nTop hosts:');
top.forEach(([h, n]) => console.log('  ' + n + '  ' + h));
console.log('\nCCTV-3 候选示例:');
c3.slice(0, 10).forEach(e => console.log('  ' + e.name + ' | ' + e.stream_url.slice(0, 110)));

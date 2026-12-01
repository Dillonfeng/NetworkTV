const fs = require('fs');
const all = JSON.parse(fs.readFileSync('E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json', 'utf8'));
const list = all.filter(e => (e.stream_url || '').includes('piccpndali.v.myalicdn.com'));
list.forEach(e => console.log((e.name || '?') + '\n   ' + e.stream_url));

const fs = require('fs');
const p = require('path').join(__dirname, '..', 'tv_ui.html');
let t = fs.readFileSync(p, 'utf8');

// 所有 173 VPS 的 CCTV URL，只要不是 dead: 开头，就加 dead:
const pattern = /"http:\/\/173\.208\.212\.130:8181\/720p\/cctv\d+\.m3u8"/g;
let before = t;
t = t.replace(pattern, m => '"dead:' + m.slice(1));

// CCTV+ 的 cd-live-stream
t = t.replace(/"https:\/\/cd-live-stream\.news\.cctvplus\.com\/live\/smil:CHANNEL\d+\.smil\/playlist\.m3u8"/g, m => '"dead:' + m.slice(1));

console.log('changed:', before !== t);
fs.writeFileSync(p, t);
console.log('done');

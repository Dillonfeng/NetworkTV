const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(p, 'utf8');

const oldLine = '"http://183.129.255.66:8480/hls/12/index.m3u8|http://74.91.26.218:82/live/cctv11hd.m3u8|http://198.204.228.26/live/cctv11hd.m3u8"';
const newLine = '"http://107.150.60.122/live/cctv11hd.m3u8|http://192.151.150.154/live/cctv11hd.m3u8|http://183.129.255.66:8480/hls/12/index.m3u8"';

if (!s.includes(oldLine)) { console.log('NOT_FOUND'); process.exit(1); }
s = s.replace(oldLine, newLine);
fs.writeFileSync(p, s, 'utf8');
console.log('CCTV-11 sources updated');

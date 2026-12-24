const fs = require('fs');
const p = 'E:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(p, 'utf8');
const NL = s.includes('\r\n') ? '\r\n' : '\n';
const anchor = ['[', '  "河南延津综合",', '  "",', '  "河南",', '  "1080p",', '  "HD",', '  "http://tvpull.dxhmt.cn:9081/tv/10726-1.m3u8"', '],'].join(NL);
if (s.split(anchor).length - 1 !== 1) { console.log('锚点异常'); process.exit(1); }
const add = ['[', '  "陕州综合",', '  "",', '  "河南",', '  "1080p",', '  "HD",', '  "http://tvpull.dxhmt.cn:9081/tv/11203-1.m3u8"', '],'].join(NL);
s = s.replace(anchor, anchor + NL + add);
fs.writeFileSync(p, s, 'utf8');
const ch = eval(s.match(/var CH=([\s\S]*?)\n\s*var /)[1]);
console.log('CH 总数', ch.length, '| 含陕州', ch.some((c) => c[0] === '陕州综合'));

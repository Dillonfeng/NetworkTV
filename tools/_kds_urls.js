const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tools/_kds.js', 'utf8');
const urls = [...new Set((s.match(/https?:\/\/[a-zA-Z0-9.\-]+[a-zA-Z0-9_\-./]*/g) || []))];
console.log('URL 数量', urls.length);
console.log(urls.slice(0, 40).join('\n'));
const eps = [...new Set((s.match(/["'`]([a-zA-Z0-9_\-/]*(program|live|channel|kds)[a-zA-Z0-9_\-/]*)["'`]/gi) || []).map((x) => x.slice(1, -1)))];
console.log('\n含 program/live/channel 的片段', eps.length);
console.log(eps.slice(0, 60).join('\n'));

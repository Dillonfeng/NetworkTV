const fs = require('fs');
const p = 'E:/Home PC/NetworkTV/HANDOFF.md';
let s = fs.readFileSync(p, 'utf8');
s = s.replace(/^当前产物：.*$/m, '当前产物：`dist\\win-unpacked\\NetworkTV.exe`（2026-12-22 16:05 重打包：单实例锁 + 时间轴重置 + 陕州综合，CH 1175 条）');
fs.writeFileSync(p, s, 'utf8');
console.log('产物行已更新');

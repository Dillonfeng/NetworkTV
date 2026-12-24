const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tools/_kds.js', 'utf8');
const i = s.indexOf('program/getAuth/live/class/program/11/');
console.log('=== 调用上下文 ===');
console.log(s.slice(Math.max(0, i - 700), i + 500).replace(/\s+/g, ' '));
const j = s.indexOf('const n=');
console.log('\n=== const n 附近 ===');
console.log(s.slice(Math.max(0, j - 300), j + 300).replace(/\s+/g, ' '));

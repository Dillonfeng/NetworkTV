const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');
const old1 = `      '-rw_timeout', '15000000',
      '-fflags', '+genpts+nobuffer',`;
const new1 = `      '-rw_timeout', '15000000',
      '-fflags', '+genpts',`;
if (!s.includes(old1)) { console.log('NOT_FOUND'); process.exit(1); }
s = s.replace(old1, new1);
fs.writeFileSync(p, s, 'utf8');
console.log('reverted nobuffer');

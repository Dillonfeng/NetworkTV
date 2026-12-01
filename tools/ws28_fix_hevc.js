const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const entry = '"http://8.137.121.66:20241/630291707",';
if (s.includes(entry)) { s = s.replace(entry, ''); console.log('removed 630291707 from HEVC_URLS'); }
else { console.log('entry not found'); process.exit(1); }
fs.writeFileSync(F, s, 'utf8');

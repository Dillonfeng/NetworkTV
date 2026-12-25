const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tv_ui.html', 'utf8');
const m = s.match(/var CH=\[[\s\S]*?\n\];/)[0];
const rows = [...m.matchAll(/\[\s*\r?\n\s*"([^"]*)",\s*\r?\n\s*"([^"]*)",\s*\r?\n\s*"山东"/g)].map((x) => x[1]);
console.log(rows.join(' | '));

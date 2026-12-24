const fs = require('fs');
const h = fs.readFileSync(require('path').join(__dirname, '..', 'tv_ui.html'), 'utf8');
const m = h.match(/var CH\s*=\s*\[([\s\S]*?)\r?\n\s*\];/);
if (!m) { console.log('CH not found'); process.exit(0); }
const CH = eval('[' + m[1] + ']');
console.log('CH条数:', CH.length);
const g = {};
CH.forEach(c => g[c[2]] = (g[c[2]] || 0) + 1);
console.log(JSON.stringify(g, null, 0));
console.log('末尾10条:');
CH.slice(-10).forEach(c => console.log(c.join(' | ')));

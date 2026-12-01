// 用法: node tools/_set_first.js CCTV-1 http://...
const fs = require('fs');
const HTML = 'tv_ui.html';
const name = process.argv[2], url = process.argv[3];
if (!name || !url) { console.log('参数不足'); process.exit(1); }
const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
let done = false;
for (let i = 0; i < lines.length; i++) {
  const t = lines[i].trim();
  if (t === '"' + name + '",') {
    const idx = i + 5;
    let line = lines[idx].trim();
    if (!line.endsWith('"')) continue;
    const has = line.endsWith('",');
    let urls = line.slice(1, has ? -2 : -1).replace(/^dead:/, '').split('|').filter(u => /^https?:\/\//.test(u));
    urls = urls.filter(u => u !== url);
    urls.unshift(url);
    if (urls.length > 3) urls = urls.slice(0, 3);
    lines[idx] = '  "' + urls.join('|') + '"' + (has ? ',' : '');
    console.log(name + ' 首选改为 ' + url);
    done = true; break;
  }
}
if (!done) { console.log('未找到 ' + name); process.exit(1); }
fs.writeFileSync(HTML, lines.join('\r\n'), 'utf8');

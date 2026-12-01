const fs = require('fs');
const html = fs.readFileSync('G:/Home PC/NetworkTV/tv_ui.html', 'utf8');
const m = html.match(/var CH=\[([\s\S]*?)\];/);
if (!m) { console.log('CH not found'); process.exit(1); }
const arr = eval('[' + m[1] + ']');
console.log('CH count=' + arr.length);
const main = fs.readFileSync('G:/Home PC/NetworkTV/main.js', 'utf8');
const h = main.match(/const HEVC_URLS = new Set\(\[([\s\S]*?)\]\)/);
const urls = h ? [...h[1].matchAll(/"([^"]+)"/g)].map(x => x[1]) : [];
console.log('HEVC count=' + urls.length);
// 校验条目列数
const bad = arr.filter(c => c.length !== 6);
console.log('malformed entries=' + bad.length);
// 本轮补丁关键标记是否在源文件
['maxBufferLength:30', 'backBufferLength:30', 'restartTr', 'recovCount', 'clearErr()', 'stopTranscode();trRetry=0'].forEach(k => {
  console.log(k + ' -> ' + html.includes(k));
});

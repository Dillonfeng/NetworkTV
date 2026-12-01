const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/tv_ui.html';
let html = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const changes = [];
function rep(name, oldStr, newStr) {
  if (html.indexOf(oldStr) === -1) { console.error('MISS', name); process.exit(1); }
  if (html.split(oldStr).length - 1 > 1) { console.error('DUP', name); process.exit(1); }
  html = html.replace(oldStr, newStr);
  changes.push(name);
}
// 出画即清除残留错误提示
rep('clear err on started',
"function markStarted(){S.playStarted=true;hideSpin();",
"function markStarted(){S.playStarted=true;hideSpin();clearErr();");
fs.writeFileSync(F, html, 'utf8');
console.log('patched changes=' + changes.length);

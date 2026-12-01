const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('G:/Home PC/NetworkTV/tv_ui.html', 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
console.log('inline script blocks:', scripts.length);
scripts.forEach((code, i) => {
  try {
    new vm.Script(code, { filename: 'inline-' + i + '.js' });
    console.log('block', i, 'OK, length=' + code.length);
  } catch (e) {
    console.log('block', i, 'SYNTAX ERROR:', e.message);
    process.exit(1);
  }
});
// main.js 语法校验
const main = fs.readFileSync('G:/Home PC/NetworkTV/main.js', 'utf8');
try { new vm.Script(main, { filename: 'main.js' }); console.log('main.js OK'); }
catch (e) { console.log('main.js SYNTAX ERROR:', e.message); process.exit(1); }

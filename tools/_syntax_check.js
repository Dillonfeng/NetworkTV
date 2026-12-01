// 抽取 tv_ui.html 内联脚本做语法检查
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('tv_ui.html', 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, idx = 0, bad = 0;
while ((m = re.exec(html)) !== null) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;
  idx++;
  const code = m[2];
  try {
    new vm.Script(code, { filename: 'inline-' + idx + '.js' });
    console.log('✅ inline script #' + idx + ' (' + code.split('\n').length + ' 行) 语法 OK');
  } catch (e) {
    bad++;
    console.log('❌ inline script #' + idx + ' 语法错误: ' + e.message);
    const stack = (e.stack || '').split('\n').slice(0, 4).join('\n');
    console.log(stack);
  }
}
console.log(bad ? '❌ 有语法错误' : '✅ 全部通过 (' + idx + ' 块)');

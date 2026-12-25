// 解析津云 assets 配置：找 API 基址与直播/频道接口
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const targets = ['assets_data_chan.json', 'assets_data_main_page.json', 'assets_data_template_s.json', 'assets_data_app_author'];
for (const t of targets) {
  const p = path.join(OUT, t);
  if (!fs.existsSync(p)) continue;
  const s = fs.readFileSync(p, 'utf8');
  console.log('=====', t, s.length);
  const urls = [...new Set(s.match(/https?:\/\/[^"'\s\\]{6,120}/g) || [])];
  console.log('  URL(', urls.length, '):', urls.slice(0, 12).join('\n         '));
  // 找 live 相关键
  const re = /"([^"]{0,40}(?:live|zhibo|tv|channel)[^"]{0,40})"\s*:\s*("[^"]{0,120}"|[^\s,}]{1,40})/gi;
  let m, c = 0;
  const seen = new Set();
  while ((m = re.exec(s)) && c < 18) {
    const k = m[0];
    if (!seen.has(k)) { seen.add(k); console.log('  CFG:', k.slice(0, 170)); c++; }
  }
}

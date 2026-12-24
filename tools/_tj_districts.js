// 1) 找 CH 中"天津卫视"的完整条目  2) 按 jinnantv.top 模式枚举天津各区自建流域名
const fs = require('fs');
const path = require('path');
const dns = require('dns');
const html = fs.readFileSync(path.join(__dirname, '..', 'tv_ui.html'), 'utf8');

console.log('=== 天津卫视 相关片段 ===');
let i = html.indexOf('天津卫视'), n = 0;
while (i >= 0 && n < 5) {
  console.log('[' + n + ']', html.slice(Math.max(0, i - 160), i + 200).replace(/\s+/g, ' '));
  i = html.indexOf('天津卫视', i + 1); n++;
}

console.log('=== 天津各区自建域名枚举 ===');
const PY = {
  和平: 'heping', 河东: 'hedong', 河西: 'hexi', 南开: 'nankai', 红桥: 'hongqiao',
  滨海: 'binhai', 塘沽: 'tanggu', 汉沽: 'hangu', 大港: 'dagang', 东丽: 'dongli',
  西青: 'xiqing', 津南: 'jinnan', 北辰: 'beichen', 武清: 'wuqing', 宝坻: 'baodi',
  静海: 'jinghai', 宁河: 'ninghe', 蓟州: 'jizhou'
};
function resolve(h) {
  return new Promise((r) => { const t = setTimeout(() => r(null), 3500); dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map((x) => x.address).join(',')); }); });
}
(async () => {
  for (const [cn, py] of Object.entries(PY)) {
    const cands = [py + 'tv.top', py + 'tv.com', py + 'tv.cn', py + 'rm.top', py + 'rmtz.top', py + 'tv.net'];
    for (const h of cands) {
      const ip = await resolve(h);
      if (ip) console.log('  解析', cn, h, ip);
    }
  }
  console.log('=== 对照：津南现有源 ===');
  console.log('  play.jinnantv.top ->', await resolve('play.jinnantv.top'));
  console.log('  jinnantv.top ->', await resolve('jinnantv.top'));
})();

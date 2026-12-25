// 通用 CH 安全插入：先解析校验，通过后才落盘（避免混排格式导致的吃条目/空洞）
// 用法: node tools/_ch_insert_safe.js <add.json>
//   add.json 形如: [["台名","URL","1080p","河北"], ...]  第 4 项可省略，默认按第 2 项省份推断
const fs = require('fs');
const path = require('path');

const P = path.join(__dirname, '..', 'tv_ui.html');
const jsonPath = process.argv[2];
if (!jsonPath) { console.log('用法: node tools/_ch_insert_safe.js <add.json>'); process.exit(1); }

const raw0 = fs.readFileSync(jsonPath, 'utf8');
const add = JSON.parse(raw0).map(x => ({ name: x[0], url: x[1], res: x[2] || '1080p', prov: x[3] }));
if (!add.length) { console.log('清单为空'); process.exit(1); }

const raw = fs.readFileSync(P, 'utf8');
const nl = raw.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);

const s = lines.findIndex(l => l.trim() === 'var CH=[');
if (s < 0) { console.log('未找到 var CH=['); process.exit(1); }
let e = -1;
for (let i = s + 1; i < lines.length; i++) { if (lines[i].trim() === '];') { e = i; break; } }

const parse = (arr, from, to) => new Function('return ' + arr.slice(from, to + 1).join('\n').replace(/^var CH=/, '').replace(/;\s*$/, '') + ';')();
const oldCH = parse(lines, s, e);
const oldNames = new Set(oldCH.filter(x => Array.isArray(x)).map(x => x[0]));

// 最后一条目的结束行
let lastEnd = -1;
for (let i = e - 1; i > s; i--) { if (lines[i].trim() === '],') { lastEnd = i; break; } }
if (lastEnd < 0) { console.log('未找到最后条目结束行'); process.exit(1); }

const skip = add.filter(a => oldNames.has(a.name));
const real = add.filter(a => !oldNames.has(a.name));
if (skip.length) console.log('跳过已存在: ' + skip.map(x => x.name).join(','));
if (!real.length) { console.log('没有需要新增的条目'); process.exit(0); }

const block = [];
for (const a of real) {
  block.push('[', '  ' + JSON.stringify(a.name) + ',', '  "",', '  ' + JSON.stringify(a.prov || '其他') + ',', '  ' + JSON.stringify(a.res) + ',', '  "HD",', '  ' + JSON.stringify(a.url), '],');
}

const out = [];
for (let i = 0; i < lines.length; i++) { out.push(lines[i]); if (i === lastEnd) out.push(...block); }
const text = out.join(nl);

// 校验
const l2 = text.split(/\r?\n/);
const s2 = l2.findIndex(l => l.trim() === 'var CH=[');
let e2 = -1;
for (let i = s2 + 1; i < l2.length; i++) { if (l2[i].trim() === '];') { e2 = i; break; } }
let CH2;
try { CH2 = parse(l2, s2, e2); } catch (err) { console.log('校验解析失败: ' + err.message + ' → 不写入'); process.exit(1); }
const bad = CH2.filter(x => !Array.isArray(x) || x.length < 6 || typeof x[0] !== 'string');
const names2 = new Set(CH2.map(x => x && x[0]));
const miss = real.filter(a => !names2.has(a.name)).map(a => a.name);
console.log('校验: 条数 ' + CH2.length + ' (期望 ' + (oldCH.length + real.length) + ')，异常 ' + bad.length + '，缺失 ' + JSON.stringify(miss));
if (bad.length || miss.length || CH2.length !== oldCH.length + real.length) { console.log('校验未通过，不写入'); process.exit(1); }

fs.copyFileSync(P, P + '.bak_insert');
fs.writeFileSync(P, text, { encoding: 'utf8' });
console.log('写入成功（备份 ' + path.basename(P) + '.bak_insert），新增 ' + real.length + ' 条');

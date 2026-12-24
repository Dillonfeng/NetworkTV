#!/usr/bin/env node
/*
 * 用云端目录(_cloud_sources.json)里的 miguhd://<pid> 给频道表补咪咕兜底源。
 * 用法：node tools/_migu_fill.js        仅统计
 *       node tools/_migu_fill.js --apply 实际写入 tv_ui.html
 */
const fs = require('fs');
const path = require('path');
const F = path.join(__dirname, '..', 'tv_ui.html');
const APPLY = process.argv.includes('--apply');

const raw = fs.readFileSync(path.join(__dirname, '_cloud_sources.json'), 'utf8');
const cloud = JSON.parse(raw);
const list = Array.isArray(cloud) ? cloud : (cloud.channels || []);

// 频道名归一化：去掉常见画质/后缀词，便于和云端目录对齐
function norm(n) {
  let s = String(n || '')
    .replace(/\s+/g, '')
    .replace(/[（(].*?[)）]/g, '')
    .replace(/(高清|超清|标清|蓝光|HD|SD|4K|8K|\+)+$/gi, '')
    .replace(/频道$/, '');
  // CCTV 只认台号（CCTV-1 综合 / CCTV1高清 / CCTV-1 → cctv1），其它台名去掉台号后缀差异
  const m = s.match(/^CCTV[-_]?(\d+)/i);
  if (m) return 'cctv' + m[1];
  if (/^CCTV/i.test(s)) return 'cctv' + norm2(s.replace(/^CCTV[-_]?/i, ''));
  return norm2(s);
}
function norm2(s) {
  return s.replace(/^(中国)?(中央)?电视台?/g, '').toLowerCase();
}
const byName = new Map();
// ① 咪咕官方目录（settings-list 的 QIANGJUN 列表，pID 就是 /migu?pid= 用的 contId）
try {
  const dir = JSON.parse(fs.readFileSync(path.join(__dirname, '_migu_dir.json'), 'utf8'));
  for (const it of dir) if (it && it.pID && it.name) byName.set(norm(it.name), String(it.pID));
} catch (e) {}
// ② 云端目录里的 miguhd://<pid>
for (const c of list) {
  const pid = (c.migu && c.migu[0]) || (String((c.sources || []).join('|')).match(/miguhd:\/\/(\d+)/) || [])[1];
  if (!pid || !/^\d{6,}$/.test(pid)) continue;
  const k = norm(c.name);
  if (!k) continue;
  if (!byName.has(k)) byName.set(k, pid);
}

const src = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const m = src.match(/var CH=\[([\s\S]*?)\];/);
if (!m) { console.log('未找到 CH 表'); process.exit(1); }
const body = m[1];
const entries = body.split(/\n\s*\[/).slice(1);

let total = 0, hasMigu = 0, fillable = 0, applied = 0;
const samples = [];
let newBody = body;
const patchList = [];

for (const e of entries) {
  total++;
  const cols = (e.match(/"((?:[^"\\]|\\.)*)"/g) || []).map((x) => x.slice(1, -1));
  if (!cols || cols.length < 6) continue;
  const name = cols[0], urlCol = cols[5];
  if (/migu\?pid=/.test(urlCol)) { hasMigu++; continue; }
  const pid = byName.get(norm(name));
  if (!pid) continue;
  fillable++;
  if (samples.length < 15) samples.push(name + ' -> ' + pid);
  const newUrl = urlCol + '|http://127.0.0.1:8321/migu?pid=' + pid;
  patchList.push([urlCol, newUrl]);
}

console.log('频道总数=' + total + '  已有咪咕=' + hasMigu + '  可补=' + fillable);
console.log('样例:\n  ' + samples.join('\n  '));

if (APPLY && patchList.length) {
  for (const [a, b] of patchList) {
    const needle = '"' + a + '"';
    if (!newBody.includes(needle)) continue;
    newBody = newBody.replace(needle, '"' + b + '"');
    applied++;
  }
  fs.writeFileSync(F, src.replace(body, newBody), 'utf8');
  console.log('已写入 ' + applied + ' 个频道的咪咕兜底源');
}

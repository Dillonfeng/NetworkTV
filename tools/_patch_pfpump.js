const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');
const before = s;

// 1) pfPump 里标记为 prefetch 请求
const oldCall = "      try { await segFetch(next.u); fetched++; }\n      catch (e) { PF.slow++; PF.failSet.add(next.u); }";
const newCall = "      try { await segFetch(next.u, true); fetched++; }\n      catch (e) { PF.slow++; PF.failSet.add(next.u); }";
if (!s.includes(oldCall)) { console.log('CALL_NOT_FOUND'); process.exit(1); }
s = s.replace(oldCall, newCall);

// 2) 水位 60s -> 40s（覆盖 playlist 全部 3 片 + 富余，不无限拉）
s = s.replace('targetSec: process.env.NTV_NO_PREFETCH ? 0 : 60', 'targetSec: process.env.NTV_NO_PREFETCH ? 0 : 40');

if (s === before) { console.log('NO_CHANGE'); process.exit(1); }
fs.writeFileSync(p, s, 'utf8');
console.log('pfPump patched OK');

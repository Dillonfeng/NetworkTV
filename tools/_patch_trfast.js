const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');
const before = s;

// 1) 降低分析量：慢源拉 2MB 分析数据要 10s+，降到 700k 可省 5-8s
const old1 = `      '-analyzeduration', (hevcHost || needLowBr) ? '2M' : '500000', '-probesize', (hevcHost || needLowBr) ? '2M' : '64k',
      '-fflags', '+genpts',`;
const new1 = `      '-analyzeduration', hevcHost ? '2M' : (needLowBr ? '700k' : '500000'),
      '-probesize', hevcHost ? '2M' : (needLowBr ? '700k' : '64k'),
      '-rw_timeout', '15000000',
      '-fflags', '+genpts+nobuffer',`;
if (!s.includes(old1)) { console.log('P1_NOT_FOUND'); process.exit(1); }
s = s.replace(old1, new1);

// 2) 首片用 0.5s，playlist 更快可用，播放器能更早开播
const old2 = `      '-f', 'hls', '-hls_time', '2', '-hls_list_size', '10',`;
const new2 = `      '-f', 'hls', '-hls_time', '2', '-hls_init_time', '0.5', '-hls_list_size', '10',`;
if (!s.includes(old2)) { console.log('P2_NOT_FOUND'); process.exit(1); }
s = s.replace(old2, new2);

if (s === before) { console.log('NO_CHANGE'); process.exit(1); }
fs.writeFileSync(p, s, 'utf8');
console.log('ffmpeg startup optimized');

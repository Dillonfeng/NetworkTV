const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');

const oldBlock = `  const hevcHost = /mgtv\\.com|122\\.55\\.252\\.134|111\\.59\\.24\\.227|hebyun\\.com\\.cn/.test(url) || HEVC_URLS.has(url);
  const vArgs = hevcHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : ['-c:v', 'copy'];`;

const newBlock = `  const hevcHost = /mgtv\\.com|122\\.55\\.252\\.134|111\\.59\\.24\\.227|hebyun\\.com\\.cn/.test(url) || HEVC_URLS.has(url);
  // 配额受限的高码率源：单个分片只容忍 2-3 次请求，并发路数上不去（实测 N>=4 直接 404），
  // 靠并发无法把余量拉开，只能降码率换取播放余量。转码到 720p/1400k 后，
  // 源侧只需稳定给到 ~2Mbps 即可流畅（原本需要 3.5Mbps+）。
  const LOWBR_HOSTS = /74\\.91\\.26\\.218|192\\.187\\.123\\.50|107\\.150\\.50\\.82|192\\.151\\.150\\.154|63\\.141\\.230\\.178|38\\.75\\.136\\.137|173\\.208\\.212\\.130|204\\.12\\.241\\.18|204\\.12\\.221\\.218|198\\.204\\.228\\.26/;
  const needLowBr = !hevcHost && LOWBR_HOSTS.test(url);
  const vArgs = hevcHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : needLowBr
      ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
         '-pix_fmt', 'yuv420p',
         '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
         '-g', '40', '-profile:v', 'main', '-b:v', '1400k', '-maxrate', '1600k', '-bufsize', '2800k']
      : ['-c:v', 'copy'];`;

if (!s.includes(oldBlock)) { console.log('BLOCK_NOT_FOUND'); process.exit(1); }
s = s.replace(oldBlock, newBlock);

// 转码分析时长也要给慢源留足（低码率分支已用 hevcHost 的值，这里放宽探查）
s = s.replace("'-analyzeduration', hevcHost ? '2M' : '500000', '-probesize', hevcHost ? '2M' : '64k',",
              "'-analyzeduration', (hevcHost || needLowBr) ? '2M' : '500000', '-probesize', (hevcHost || needLowBr) ? '2M' : '64k',");

fs.writeFileSync(p, s, 'utf8');
console.log('transcode low-bitrate branch added');

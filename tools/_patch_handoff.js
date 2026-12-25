const fs = require('fs');
const p = 'E:/Home PC/NetworkTV/HANDOFF.md';
let s = fs.readFileSync(p, 'utf8');
const NL = s.includes('\r\n') ? '\r\n' : '\n';
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());

s = s.replace(/^更新时间：.*$/m, '更新时间：' + stamp);
s = s.replace(/^当前产物：.*$/m, '当前产物：`dist\\win-unpacked\\NetworkTV.exe`（' + stamp + ' 打包，含单实例锁 + 时间轴重置）');

const section = [
  '## 0.8 2026-12-22 假卡顿日志刷屏（时间轴基线失配）+ 单实例锁',
  '',
  '**现象**：播「河南延津综合」（`tvpull.dxhmt.cn:9081/tv/10726-1.m3u8`）画面正常，但 startup.log 每秒一条',
  '`[stall] 卡 94.0s 权重 8 … 卡顿分达标（转码中）→ 换备源 → 转码中无备源可切 → 续载 #1`，末尾 `[tr] ffmpeg eof sig=SIGKILL`。',
  '用户观感流畅，与实际播放不符。',
  '',
  '**根因**：卡顿判定用 `ct > S.lastPos + 0.3` 判「画面在前进」。转码会话被重建时 ffmpeg 输出从 0 重新开始，',
  '`ct` 归零而 `S.lastPos` 仍停在旧位置（94s），条件永远不成立 → 被判成「已卡 94 秒」，每秒重复计分并触发换源。',
  '`restartTr()` 只重挂 hls、默认「复用同一路转码输出，时间轴不会回到 0」，但会话被 SIGKILL 后新会话确实从 0 开始。',
  '',
  '**修复（tv_ui.html stallTimer）**：`ct < S.lastPos - 5` 视为时间轴重置，按新 ct 重建 `lastPos/lastPosAt/stallSince`，',
  '清 `_stallOpen/_trStallN/recovCount`，不计分，并打印 `[tl] 时间轴重置 ct=… 旧基线=… → 重建基线，不计卡顿`。',
  '',
  '**单实例锁（main.js）**：在 `startProxy()` 之前 `app.requestSingleInstanceLock()`；拿不到锁直接 quit，',
  '不再起第二套 6 个进程、不再先抢 8321；首个实例监听 `second-instance`，把已有窗口 restore/show/focus。',
  '',
  '**验证（2026-12-22）**：',
  '- 单实例：连续启动两次，第二次日志 `[app] 已有实例在运行 → 本次启动退出（不启动代理/窗口）`，进程数不变，窗口仍一个；',
  '- 真播：河南延津综合 120s，起播 4s、117/120s、卡顿 0、黑屏 0、错误 0、缓冲 33s；',
  '- 故障注入（CDP 置 `S.lastPos = ct + 900`）：日志 `[tl] 时间轴重置 ct=52.0 旧基线=951.8`，',
  '  `[stall] 卡` 0 次、`无备源可切` 0 次，基线 3s 内回到 ct 并继续推进；',
  '- 进程基线：正常运行 6 个（主 + GPU + 网络 utility + 音频 utility + 主界面 renderer + 常驻 webview renderer），',
  '  同一父进程即单实例；此前「5 个」是 webview renderer 恰在重启窗口内的瞬时值。',
  '',
  '---',
  '',
  ''
].join(NL);

const anchor = NL + '## 0.7 2026-12-21 泰安/聊城直链尝试';
if (s.split(anchor).length - 1 !== 1) { console.log('锚点 0.7 命中异常'); process.exit(1); }
s = s.replace(anchor, NL + section + '## 0.7 2026-12-21 泰安/聊城直链尝试');
fs.writeFileSync(p, s, 'utf8');
console.log('HANDOFF 已更新，时间戳', stamp);

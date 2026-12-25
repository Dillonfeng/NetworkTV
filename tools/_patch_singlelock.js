// 一次性补丁 v2：兼容 CRLF/LF 混排
const fs = require('fs');
const p = 'E:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');

const NL = s.includes('\r\n') ? '\r\n' : '\n';
const reA = /const isElectron = typeof process\.versions !== 'undefined' && !!process\.versions\.electron;(\r?\n){2}\/\/ 代理在顶层立即启动（不依赖 GUI 就绪），端口占用时不阻塞应用(\r?\n)startProxy\(\)\.then\(\(\) => \{/;
const reB = /(\r?\n)if \(isElectron\) \{(\r?\n)  \/\/ Electron 主进程：启动窗口/;
const reC = /(\r?\n)(  let win = null;)(\r?\n)/;

const hits = [reA, reB, reC].map(r => (s.match(new RegExp(r.source, 'g')) || []).length);
console.log('锚点命中', hits.join(' / '));
if (hits.some(n => n !== 1)) { console.log('锚点不唯一或缺失，终止'); process.exit(1); }

const newA = [
  "const isElectron = typeof process.versions !== 'undefined' && !!process.versions.electron;",
  "",
  "// ---- 单实例锁：必须在启动代理之前拿到 ----",
  "// 否则双击两次会起两套 6 个进程，第二个还要先抢 8321 再退出，期间窗口可能已经画出来。",
  "let singleInstance = true;",
  "if (isElectron) {",
  "  const appEarly = require('electron').app;",
  "  singleInstance = appEarly.requestSingleInstanceLock();",
  "  if (!singleInstance) {",
  "    log('[app] 已有实例在运行 → 本次启动退出（不启动代理/窗口）');",
  "    appEarly.quit();",
  "  }",
  "}",
  "",
  "// 代理在顶层立即启动（不依赖 GUI 就绪），端口占用时不阻塞应用",
  "if (singleInstance) startProxy().then(() => {"
].join(NL);

s = s.replace(reA, newA);
s = s.replace(reB, NL + 'if (isElectron && singleInstance) {' + NL + '  // Electron 主进程：启动窗口');
s = s.replace(reC, NL + '  let win = null;' + NL +
  '  // 单实例锁的配套：重复启动时把已有窗口叫到前台，而不是静默失败' + NL +
  "  app.on('second-instance', () => {" + NL +
  '    if (!win) return;' + NL +
  '    try { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } catch (e) {}' + NL +
  '  });' + NL);

fs.writeFileSync(p, s, 'utf8');
console.log('已写入，新长度', s.length);

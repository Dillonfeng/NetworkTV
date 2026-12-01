const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/HANDOFF.md';
let md = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const anchor = '# NetworkTV Handoff\n\n> 2026-11-20 · 交接时 Electron 不在跑，dist 无可用打包产物。\n\n---\n\n## 项目是什么';
if (md.indexOf(anchor) === -1) { console.error('anchor MISS'); process.exit(1); }
const section = [
'# NetworkTV Handoff',
'',
'> 2026-11-21 · 最新状态见下节；旧文（E 盘、584 台）为历史记录，已作废。',
'',
'---',
'',
'## 2026-11-21 当前状态（#26 切台泄漏 / 播放卡死 已修复并打包）',
'',
'- **项目路径**：`G:\\Home PC\\NetworkTV`（外接硬盘，需带到另一台电脑续作；所有脚本/产物落 G 盘 `tools/` 与项目目录，勿留 C 盘临时目录）。',
'- **数据规模**：`tv_ui.html` 内 `var CH` 共 **954** 台；`main.js` `HEVC_URLS` **15** 条；条目列数校验 0 畸形。',
'- **入口/端口**：`main.js` + 单页 `tv_ui.html`；本地代理 **8321**；开发版 CDP **9229**，打包版 CDP **9230**（启动加 `--remote-debugging-port=9230`）。',
'- **打包产物**：`dist\\win-unpacked\\NetworkTV.exe` + `resources\\app.asar` + `resources\\bin\\ffmpeg.exe`（本轮补丁已打入，20:42 构建）。`npm run dist`（electron-builder，target=dir）；打包前必须结束全部 NetworkTV/electron 进程，否则锁 `v8_context_snapshot.bin`。',
'',
'### 本轮修了什么',
'',
'1. **切台会话泄漏（主因）**：`play()` 切台先调 `stopTranscode()` 主动通知主进程 kill 旧 ffmpeg 会话；主进程 `ensureTrSession` 的 ffmpeg `exit` 回调标记 `dead`、收集 stderr 写日志、3 秒后延时回收死会话并 `trSessions.delete`。旧版会话目录逐台累积（3→7），现连切 5 台 `trDirs` 恒为 1。',
'2. **缓冲加厚**：`maxBufferLength:30`、`maxMaxBufferLength:60`、`backBufferLength:30`；分片/清单/清晰度加载重试 `fragLoadingMaxRetry:4`、`manifest/levelLoadingMaxRetry:3`、退避 1000ms。',
'3. **转码流错误恢复**：`attachTr` 区分 `NETWORK_ERROR`（退避 `startLoad`，5 次调 `restartTr` 重建会话）与 `MEDIA_ERROR`（前 2 次 `recoverMediaError`，否则重建）；`restartTr` 销毁旧 hls、`stopTranscode()`、600ms 后 `startTranscode`，并重置 `trRetry`。',
'4. **卡顿自愈 watchdog**：每秒取样 `currentTime` 与 `readyState`；出画后停滞 8s、未出画停滞 12s 无进度调 `recoverCurrent()`；30s 内连续重启 3 次仍失败则提示"无法连接·该频道源暂不可用"，不再无限循环。出画（`markStarted`）即 `clearErr()` 清除残留报错。',
'5. **主进程日志**：ffmpeg 异常退出写 `startup.log`（exit code + 尾部 stderr），便于区分真死源与偶发冷启动。',
'',
'### 验收结论',
'',
'- 开发版（9229）与打包版（9230）连切 CCTV1/2/4/5/6 五台转码台：出画后 `trDirs` 恒 1，不累积；慢启动/偶发断流源经自愈重建后出画，长时播放 `currentTime` 稳步前进，未卡死。',
'- 咪咕部分 ProgramID 首访偶发 `Error opening input: Invalid data`（下游鉴权/瞬时不可达），重放或自愈可恢复，属活源偶发冷启动，非程序缺陷。',
'',
'### 待决（需用户拍板，勿自行决定）',
'',
'- **打包形态**：当前 `dir` 解包目录；可选 electron-builder `portable` 单 exe（内嵌 ffmpeg 随包自解压，预估 250–300MB，首启慢、杀软易报），或换 Tauri 原生框架。方向未定。',
'- 已移除的 7 台真死咪咕源（见下）是否有同频道其他 ProgramID 变体可补采，本轮仅做移除、未扩源。',
'',
'### 复用脚本（均在 `tools/`）',
'',
'`syntax_check.js`（内联 JS + main.js 语法校验）、`prepack_check.js`（频道数/HEVC/补丁标记）、`asar_verify.js` + `asar_main.js`（asar 内补丁与数据校验）、`repro_switch.js`（开发版 9229 连切）、`dist_smoke.js`（打包版连切，端口参数）、`watch_one.js` / `dist_watch.js`（单台加长观察状态机）、`check_transcode.js`（转码判定）、`patch_front.js` / `patch_watchdog.js` / `patch_clearerr.js` / `patch_main.js`（补丁留档，勿重复执行）。',
'',
'### 已移除 7 台真死咪咕源（url，勿再加入）',
'',
'`626065193`、`838153729`、`626064703`、`915512915`、`608935797`、`617290047`、`624878271`（均前缀 `http://8.137.121.66:20241/`）。',
'',
'---',
'',
'> 以下为 2026-11-20 旧交接记录（历史口径，路径/数据已过时）。',
'',
'---',
'',
'## 项目是什么'
].join('\n');
md = md.replace(anchor, section);
fs.writeFileSync(F, md, 'utf8');
console.log('HANDOFF updated, length=' + md.length);

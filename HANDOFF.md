# NetworkTV 项目状态交接（Handoff）

更新时间：2026-11-27 17:45
当前产物：`dist\win-unpacked\NetworkTV.exe`（17:40 打包，约 188MB，ffmpeg 已随包）

---

## 1. 目标

Electron 电视端应用，免费公共 IPTV 源，要求央视频道播放稳定、卡顿可定位。
源清单来自 `E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json`（37977 条），频道候选源写在 `tv_ui.html` 的 `CH` 里，多源用 `url1|url2|url3`。

核心约束（用户明确要求）：
- **不要靠换源解决问题**，要针对不稳定源本身做稳健处理；
- 卡顿要找到根因，不能只给"测一次通过"；
- 验证必须走真实播放路径，不能只测分片下载。

---

## 2. 运行方式

```powershell
# 开发/调试（带 CDP，供自动测试）
.\node_modules\electron\dist\electron.exe --remote-debugging-port=9222 .

# 仅启动代理（无界面，用于命令行验证）
node main.js

# 打包
npm.cmd run dist
```

代理固定监听 `127.0.0.1:8321`。日志：`%LOCALAPPDATA%\NetworkTV\startup.log`（只含 renderer 日志；主进程 [seg]/[disc] 日志走 stdout）。

---

## 3. 代理能力（main.js）

| 路径 | 作用 |
|---|---|
| `/proxy?u=<url>` | 跟随 3xx、重写 HLS 列表、分片走并发下载+缓存 |
| `/tr?u=<url>` | 本地 ffmpeg 转码兜底，302 到 `/tr/<id>/index.m3u8` |
| `/probe?u=<url1\|url2\|url3>` | 并发探测各源：拉列表 + 取最后一片前 64KB，返回可用性与实测 kbps，供播放器选源 |

关键机制：
- **自适应并发**：`SEG_HOST_N` / `SEG_HOST_CAP`，从 2 路起步，成功才爬升，失败锁定上限（部分源对同片请求限 2–3 次，超了直接 404）。
- **播放优先**：`segPlayWait` + `SEG_MAX_ACTIVE=10` + `SEG_MAX_PREFETCH=2`，预取给播放让路。
- **预取门禁**：`PF.playServed`，首个播放分片到货前不预取。
- **预取失败可重试**：`PF.failSet` 改为 Map，失败 6 秒后可重试（之前永久拉黑导致预取残缺）。
- **分片校验**：`isPlaylistBytes` / `looksLikeErrorBytes`，返回 m3u8/HTML 判为失败，2 次后 502，不再喂给 hls.js。
- **404 换连接重试**：`plainGet(u, n, fresh=true)` 带 `connection: close`，绕开坏边缘节点。
- **列表短缓存 + 去重**：`PL_CACHE`(5s) / `PL_INFLIGHT`，预检刚拉过的列表播放器可直接命中。
- **时间轴 discontinuity**：
  - `PL_LINEAGE` + `lineageOf()`：列表刷新时若后端血统（host+目录+文件名前缀）变化，在首个 `#EXTINF` 前插入 `#EXT-X-DISCONTINUITY`；
  - `SEG_PTS` / `DISC_BEFORE` / `noteSegPts()`：解析 TS 首帧 PTS，相邻分片不连续时也打标记。
- **转码分支**：HEVC 源升码率参数；`LOWBR_HOSTS` 命中时降到 720p/1400k（`hls_time=2`、`hls_init_time=0.5`）。

---

## 4. 播放器（tv_ui.html）

- **选源**：打开频道先 `/probe` 并发探测，按实测 kbps 选最优；失败后环形遍历未试过的源（`S.srcTried`），不会卡在最后一个源。
- **复用**：`S.lastGood` / `S.lastGoodAt`，10 分钟内重开同频道直接复用上次可用源，跳过探测。
- **起播超时**：20s 且仅在 `!S.playStarted` 时换源（12s 会误杀首帧慢的源）。
- **自动续播**：1s 定时器，`paused && readyState>=2 && 缓冲>=1s` 时 `video.play()`，修复"有缓冲但画面不动"。
- **卡顿兜底**：连续卡顿 `recovCount>=2` 切本地转码；`>=3` 换源。
- hls 配置：`manifestLoadingTimeOut`/`levelLoadingTimeOut` = 20000（与代理 2×4s 拉取对齐，避免播放器先放弃）。

---

## 5. 已查明的根因

1. **源站分片间歇 404（连接正常）**
   同一 URL 先 404、几秒后 200，是 CDN 边缘未同步。对策：换新连接重试 + 预取失败可重试。
2. **同一频道被负载均衡到多套后端，时间轴互相独立**
   证据：同一会话内出现 `192.187.123.50/live/cctv13/segment_94498.ts` 与 `192.187.115.106/live/cctv13md/segment_67566.ts`；播放器 `ct` 从 56.5 跳到 17041（+16985s），与 buffer 16988s 完全吻合。
   对策：血统检测 + 插入 `#EXT-X-DISCONTINUITY`，让 hls 重锚时间轴（不再 bufferAppendError）。
3. **预取与播放抢并发槽**（已修复：槽位分离 + 播放优先）
4. **自身回归（已修复）**：`PL_LINEAGE` 定义缺失但 `rewritePlaylist` 已引用，导致所有频道列表接口 502、hls 重试 → 表现"所有台加载很久"。已补定义，实测青岛列表恢复 HTTP 200。

---

## 6. 验证工具与判定

| 工具 | 用途 |
|---|---|
| `tools/_cdp_play.js <频道> <秒>` | 真实播放器验证：自动打开频道、逐秒采样、抓 hls 错误，输出起播/播放/卡顿/错误 |
| `tools/_cdp_play.js ALL 18` | 全 CCTV 频道扫描（单台 18s） |
| `tools/_ts_probe.js <频道> <源号> [direct]` | 解析分片编码类型与首帧 PTS，判断是否时间轴跳变 |
| `tools/_extinf.js <频道> <源号>` | 打印源列表的 EXTINF/TARGETDURATION/MEDIA-SEQUENCE |

判定：`播放率 >= 60% && 卡顿 <= 1 && hls 错误 == 0` 为通过。单次通过不代表根因解决，需覆盖跳变窗口。

最近实测：
- 青岛新闻综合：起播 4s / 再开 2s，17–19s 内 0 卡顿 0 错误；
- CCTV-1：起播 2s；
- CCTV-13：出现过 58/90s 连续播放、0 次 bufferAppendError（跳变后能自动恢复）。

---

## 7. 未闭环 / 下一步

1. **血统 discontinuity 尚未在真实跳变窗口验证**：源正常时跑 `node tools/_cdp_play.js CCTV-13 90`，确认日志出现 `[disc] 后端切换 A -> B` 且 `ct` 不再跳几万秒。
2. **全频道真实覆盖未完成**：`_cdp_play.js ALL 18` 跑一遍出表（之前"18/18"只是下载测试，不算数）。
3. 源整体不可用窗口（如清单 TTFB 18s、全源超时）无法靠本地机制解决，只能等待或换候选源；此时表现为起播失败，不是卡顿。
4. 转码兜底启动仍需 15–40s，仅作最后手段。

---

## 8. 注意事项

- `tools/` 下曾产生大量临时日志与补丁脚本，已清理；保留 `_cdp_play.js`、`_ts_probe.js`、`_extinf.js`。
- 修改 `main.js`/`tv_ui.html` 后务必：`node --check main.js` + `node tools/_syntax_check.js`（inline script 语法）。
- 文件偶发被进程占用导致编辑失败，先结束 `node`（跑 main.js 的）与 `electron`/`NetworkTV` 进程，必要时用 node 脚本改写。

## CCTV-2 官方源接入（进行中 · 方案A）

### 已完成
- authKey 逆向成功：`setH5Str` 经去混淆证实是**标准 MD5**（md5("abc")=900150983...）。
  公式：`authKey = ms + '-' + rand3 + '-' + md5(channel + ms + rand3 + SALT)`
  - ms = Date.now()（与 hbss 相同）
  - rand3 = floor(random()*1000)，若 rand3-100<0 则 +100（三位数）
  - SALT = 'a4220a71b31746908fa3e7fdd7a6852a'
  - md5 小写；已用样本 `1796105769160-933-45188e149ccb9823075a3b39fcfddfab` 反推吻合
- new route（main.js）：`GET http://127.0.0.1:8321/cctv?c=cctv2`
  - `serveCctv` / `_cctvResolve` / `_cctvAuthKey` / `_cctvPickVariant`
  - 调 `https://vdnx.live.cntv.cn/api/v3/vdn/live?channel=cctv2&vn=1&pdrm=1&uid=&hbss=<ms>`
    headers: `User-Agent:UA`、`Referer:https://tv.cctv.com/`、`auth-key:<签名>`
  - 取 `manifest.hls_cdrm`（备用 backup.hls_cdrm）；若为多码率主清单，降级到最高码率（首个 EXT-X-STREAM-INF）变体媒体清单；再 302 到 `/proxy?u=<m3u8>`
- tv_ui.html：CCTV-2 源字符串首位加入 `http://127.0.0.1:8321/cctv?c=cctv2`（原 2 个源保留作备用）
- 语法校验通过；dev 实例已停止，8321 空闲。改动**未提交 git**。

### 追加修复（2026-12-01 第二轮 · 用户反馈）
1. **控件不自动隐藏**：webview 是独立渲染层，host 的 `#player` 收不到 mousemove，`hideNowbar` 的 5s 计时永不启动。
   - 新增 `tv_preload.js`（webview preload）：guest 内监听 mousemove/mousedown/wheel/touchstart/keydown → `ipcRenderer.sendToHost('ntv-poke')`；
     **必须过滤 `e.isTrusted===false`**，否则官方播放器自身派发的合成 mousemove 会让控件永不隐藏。
   - host `offWire()` 监听 `ipc-message` → `pokeNowbar()`（向 `#player` dispatch mousemove 以复用原有 5s 计时）。
2. **官方源播不了不回退**：`playReal` 进 webview 后直接 return，无失败检测。
   - `tv_preload.js` 每 3s 检测（10s 后才判）：播放器提示文案（`暂不支持播放该时段内容` / `该视频已下架` 等）、`video.error`、页面 complete 仍无 video → `sendToHost('ntv-offfail')`。
   - host `offFail()`：`S.offFail=true` → `hideOff()` → `playReal(S.cur,true)` 继续走原 hls.js 源列表；
     `playReal` 里官方分流加 `&&!S.offFail`；`play()` 开头重置 `S.offFail=false`。
   - 实测 CCTV-8：t≈12s 触发回退，webview 关闭，普通源转码出画（1920x1080, readyState=4）。
3. **webview 视口偶发 0x0**（频道切换/首帧布局未就绪导致“被截断”）：`showOff` 后 0/120/400/900/1600ms 多档强制 reflow + 重注入；`window.resize` 时若 `offMode` 重注入。
   - `offInject` 注入脚本改为“每次调用都 apply 一次，interval 只挂一次”，避免之前 `__ntvCrop` guard 让后续重排失效。
4. 打包：`package.json` 的 `build.files` 已加入 `tv_preload.js`（否则 asar 内缺 preload，功能静默失效）。
5. **CCTV-1 补入官方优先名单**：`OFF_NAME` 增加 `'CCTV-1':'cctv1'`、`'CCTV-9 (576i)':'cctv9'`。
   - 探测结果：`https://tv.cctv.com/live/cctv1/` 可用（200，含 `#player`）；
     `cctv4k`/`cctv8k`/`cgtn`/`cgtnfrench`/`cgtnspanish`/`cgtnarabic`/`cgtndocumentary` 均 404（官方无直播页），只能继续用第三方源。
- 实测 CCTV-13：`#player`/video 1266x763 全屏，readyState=4，控件 12s 后稳定 `hid`。
- 实测 CCTV-1：官方页提示「由于播出安排变更，暂不支持播放该时段内容」→ 15s 触发回退，转码启动（官方侧版权限制，非本地问题）。

### 真因结论（2026-12-01 实测推翻“多CDN混编解码”假设）- v3 接口只返回 `manifest.hls_cdrm`（`drm:"1"`）；`pdrm=0`/`vn=2` 均拿不到明流（SSL 报错或 status≠1）。
- 去掉路径里的 `cdrm`（`/ldocctvwbcd/ldcctv2_1/index.m3u8`）虽 200，但指向的变体 `ldcctv2_1_hd.m3u8` 直接 404（失效模板）；volcfcdn 同类路径也 404。
- 下载 `hls_cdrm` 分片：TS 同步头 6047/6047 全对（非网络损坏），但本地 ffmpeg 解码**每一帧都报** `concealing 3600 DC/AC/MV errors`（整帧全宏块错误）→ 视频 ES 载荷被 DRM 加扰。
- 这就是 hls.js 报 `bufferIncompatibleCodecsError` 的真因；**方案A（钉单一 host）修不了它**，因为问题不在 host 轮换。

### 解决：内嵌官方播放页（webview）— 已完成
- 央视流第三方无法解码，改为用 `<webview>` 内嵌 `https://tv.cctv.com/live/<id>/`，由官方播放器自行处理 DRM。
- tv_ui.html 改动：
  - `OFF_USE=true`（覆盖 CCTV-2~17，`OFF_NAME`）；`play()` 对官方频道直接走 `playReal`，跳过被 DRM 毒化的 `/cctv` 探测。
  - `<webview id="offv">` 改为**始终布局、用 opacity 隐藏**（`display:none` 会让 guest 视口卡在 0x0/150px，这是历史“尺寸没搞定”的真因）。
  - `offInject()`：guest `dom-ready` 后注入 CSS，只保留 `#player` 播放器区并铺满视口（隐藏站点导航/侧栏/广告），并尝试自动播放。
  - `#nowbar` z-index:9 / `#spinner` z-index:8，保证控件盖在 webview 之上。
  - `stop()` 调用 `hideOff()`：opacity 0 + `src=about:blank`，退出即停声。
- 实测（CDP，非沙箱启动 electron + 检查 guest）：CCTV-2 guest `window.innerWidth/Height=1266x763`，`#player`/video `1266x763` 全屏，`video.readyState=4`、`currentTime` 递增、`1280x720`、无错误 → 官方视频正常播放。
- 注意：CCTV-1 不在 `OFF_NAME`，仍走原 hls.js 路径（本次未改）。`main.js` 的 `/cctv` 路由保留但官方频道已不再使用。
- 改动**未提交 git**。

### 验证方式（更新）
- 官方频道：`tools/_cdp_play.js` 只测主页面 `<video>`，对 webview 无效；需用临时脚本列出 `/json/list` 里的 `webview` target，连 guest 的 CDP 检查 `#player video` 的 `readyState/currentTime/videoWidth`。
- 环境注意：Electron GUI 在沙箱内会因缓存写入被拒而崩溃；须用**非沙箱**启动，且 electron 与测试脚本放在**同一条命令**内执行，命令结束进程会被回收。

### vdnx 返回结构（已确认）
`{"status":"1","play":"1","manifest":{"hls_cdrm":"<master m3u8>"},"backup":{"hls_cdrm":"..."},"client_sid":"..."}`
CDN 域名/region 会轮换；无 auth-key 时 status=20「暂时无法播放」。

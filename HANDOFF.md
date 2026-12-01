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

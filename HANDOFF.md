# NetworkTV 项目状态交接（Handoff）

更新时间：2026-12-06 10:00
当前产物：`dist\win-unpacked\NetworkTV.exe`（2026-12-06 08:41 打包，188MB，已含 `ab3d4cc`）
代码状态：分支 `feat/cloud-sync`，最新提交 `ab3d4cc`（fix(carousel): 卡顿恢复不再回跳已看片段）；本地另有 `38f8549`/`f13fcbd`/`c7ccf28`，均未 push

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

---

## 9. 云图TV（畅享TV 1.1.5）逆向：青岛区县频道

### 接口（可用）
- Host：`http://nowtv-new.xiaoyouzb.net`（`.cn` 已无解析）
- 签名：`nwtime=<unix 秒>&sign=md5("fungolive"+nwtime)`，缺签名返回 `{"code":-25,"errorMessage":"sign check error"}`
- 响应解密（`RequestHandler.decodeEPG`）：`data` 先删前 2 字符，再删下标 20 的字符，base64 解码即 JSON
- 频道列表：`GET /channel/get_df_channel_by_province?province=山东`（233 条）
- 播放源：`GET /channel/get_channel_source?tvId=<contentId>&uid=&s_ver=1.1.5`

### APK 内 JS 插件解密（`org.fungo.jsparser.Parser.decrypt`）
base64 解码 → 每字节 `(b-1)&0xff` → 再 base64 解码 → 去掉 SALT `com.yuntu.a8.info.encrypt`。
`assets/js/*.js` 全部可解。`other_live.js` 里老代理 `http://xproxy.tvesou.com/lk/pplive.m3u8` 域名已被他人接管（返回博客首页），不可用。

### 青岛区县源映射（已加入 `CH`，山东组）
| 频道 | tvId | 源 |
|---|---|---|
| 青岛黄岛新闻 | 191584 | `jsylivealone302.iqilu.com/huangdao/huangdao_tv01.m3u8` / `v.91kds.com/b7/iqilu.m3u8?id=sdqdhd1&pwd=jsdecode` |
| 青岛黄岛生活 | 191585 | huangdao_tv02 / `sdqdhd2` |
| 青岛即墨新闻综合 | 189432 | `/live/jimo_tv01.m3u8` / `sdqdjm1` |
| 青岛即墨生活服务 | 189433 | `/live/jimo_tv02.m3u8` / `sdqdjm2` |
| 青岛平度新闻 | 189483 | `livealone302.iqilu.com/pingdu/pingdu_tv01.m3u8` / `sdqdpd1` |
| 青岛平度生活 | 189484 | pingdu_tv02 / `sdqdpd2` |
| 青岛崂山电视台 | 90858 | `sdqdls1` |
| 青岛胶州新闻/生活 | 90864/90865 | `sdqdjz1` / `sdqdjz2` |
| 青岛莱西综合/生活 | 90868/90869 | `sdqdlx1` / `sdqdlx2` |
| 青岛李沧频道 | 91608 | `sdqdlc1` |

### 网络限制（重要）
- 本机出口 `210.21.230.186`（深圳联通），上述源**全部不可达**：
  - `v.91kds.com`(162.4.84.215)：TCP 可连，带该 Host 的请求立即 RST
  - `jsylivealone302.iqilu.com`（移动 CDN 4 节点）超时；同 IP 换 `jsylivealone` vhost 返回 403（vhost/运营商级 ACL）
  - 山东电信内网 `150.138.8.143` 公网超时；腾讯 CDN `livealone302` 可连但路径 404
- **不要把结论写成「云图源全是移动专属」**：2026-12-02 抽样广东 37 个频道（36 个 http(s) 源）验证：
  - 只有 8 个落在 `v.91kds.com`（全部 ECONNABORTED，和山东一样被 RST）
  - 其余 28 个是各台自有域名，其中 3 个当场可播：`v.zsbtv.com.cn`（中山）、`iswtv.swrtv.com`（汕尾）、`epaper.pybtv.cn`
  - 大量 404 / ENOTFOUND / 403，说明**云图清单本身老化**，它更适合当「频道目录」，不宜当「可用源」用
- 本机网络更像被企业/校园防火墙过滤（对特定 Host 直接 RST、TLS 存在自签中间人证书、Cloudflare/DoH 被断），不能直接推断成运营商限制。

### RST 定性证据（2026-12-02，curl -v）
- `v.91kds.com` → `162.4.84.215` 在 223.5.5.5 / 119.29.29.29 / 180.76.76.76 三个解析器上答案一致，排除 DNS 投毒。
- HTTP：连接建立后 `Request completely sent off` → `Empty reply from server`（服务端/链路不发响应即断）。
- HTTPS：`Send failure: Connection was aborted`，连 TLS ClientHello（含 SNI）都发不出去，`sent 0 of 449 bytes`。
- 结论：拦截发生在 **HTTP 请求/TLS 握手之前**，属链路侧 DPI，**不是**应用的「用户绑定/MAC 绑定」——若是账号或 MAC 校验，握手会完成并返回 403/401。
- **APK 内取证明**：全包搜索 `jsdecode` / `91kds` 命中 0 次（`pwd=` 只在 classes3.dex，`sourceLabels` 在 classes3.dex + liblsvmp.so）。说明畅享TV **不对 91kds 做任何特殊处理或自带代理**，就是把接口返回的 URL 原样交给播放器。
  ⇒ 只要投影仪（家庭移动固网）能播，那条链路必然可达该域名；公司联通 / 深圳移动 4G 被 RST 属各自链路的独立过滤。
- 待验证：家庭移动固网（与投影仪同一 Wi-Fi）实测 `黄岛新闻`。移动 4G 热点与固网出口不同，不能互推。

---

## 10. 当前状态（2026-12-02 12:20）

### 已完成
- `tv_ui.html` 的 `CH` 新增 12 个青岛区县频道（山东组、青岛 QTV-6 之后）：
  黄岛新闻/生活、即墨新闻综合/生活服务、平度新闻/生活、崂山电视台、胶州新闻/生活、莱西综合/生活、李沧频道。
  - 黄岛/即墨/平度：iqilu CDN + 91kds 双源；崂山/胶州/莱西/李沧：仅 91kds 单源。
  - 91kds 地址形如 `http://v.91kds.com/b7/iqilu.m3u8?id=sdqdxx1&pwd=jsdecode`，`pwd=jsdecode` 是否为纯口令（直接回 m3u8）**尚未验证**。
- 已重新打包：`dist\win-unpacked\NetworkTV.exe`（2026-12-02 12:11），已确认 `resources\app.asar` 内包含新增频道字符串。
- `node tools\_syntax_check.js` 通过。
- 改动**未提交 git**。

### 待验证（晚上，移动网络，与投影仪同一网络）
1. 直接打开「青岛黄岛新闻」→ 看是否出画、清晰度、卡顿。
2. 若失败，抓 `/proxy?u=` 的返回：区分两种原因
   - iqilu 返回 403/超时 → 移动线路也不通，需换源；
   - 91kds 返回 HTML/JS 而不是 `#EXTM3U` → 需要在 `main.js` 的 `/proxy` 里加一层 jsdecode 解包（先看返回内容形态再写）。
3. 崂山/胶州/莱西/李沧只有 91kds 单源，重点看它们能否出画。
4. 通过后：把山东其余地市（233 条列表里还有济南、烟台、潍坊等）按同样方式补齐，再提交 git 并重新打包。
5. **如果移动网络也全不通**：说明云图的区县源已整体失效，策略改为「云图只当频道目录」，另找该台的官网/H5/融媒体 App 源（参考 §11 第 3 条），找不到就不加，避免堆死链。

### 参考命令
- 真实播放器验证：`node tools\_cdp_play.js 青岛黄岛新闻 30`（需先以 `--remote-debugging-port=9222` 启动；注意 Electron 在沙箱内会崩，需非沙箱）

---

## 10.1 黄岛新闻修复（2026-12-02 19:30，已闭环）

### 根因（推翻 §9 的「移动线路即可播」假设）
- `v.91kds.com` 域名已被挪作他用：根路径/任意无扩展名路径返回广告跳转页（`Redirecting...` + 反广告脚本），
  任何带扩展名的路径（`/b7/iqilu.m3u8`、`/b7/test.txt`、`/abc.m3u8`）一律 `socket hang up`（TCP 已建立、请求发出后被断）。
  **域名 NS 已变成 `ns1/ns2.parklogic.com`（域名停放）**，即 91kds 已整体失效；云图 API 仍返回它，只是云图数据陈旧。
- `jsylivealone302.iqilu.com` 是山东移动专属 CDN（CNAME → `txlivecdn.com` → `dcloudlive`）：
  本机（深圳移动宽带 120.231.206.138）对 9 个解析 IP 全部挂起；同类路径 `/nosuch/x.m3u8` 也挂起，非资源缺失。
  官网 `http://www.qwmedia.cn/tv.html?tv` 在同一网络下播放器同样报 network error → **证明与本应用无关**。
- 用户的投影仪 APK 能播、且李沧消失，说明 App 侧有别的东西（`parseSource()` 是 native 方法，Java 层看不到 URL 重写）；
  但官方「闪电云」平台接口能直接拿到可用流，按它接入即可，无需继续逆向 native。

### 可用源（litenews 官方接口，已接入）
- `GET https://app.litenews.cn/v1/app/play/tv/live?_orgid_=<机构号>`（Referer 任意即可；Node 请求返回纯 JSON，JSONP 也能解）
- 每条 `stream` 是 `https://alivealone302.litenews.cn/<org>/<hash>/playlist.m3u8?k=&t=`（主清单，含 `wsSession` 会话参数，指向 `100ycdn.com`）。
- 实测：主清单 200 → 变体 200 → 分片 200（首字节 0x47，TS 正常），分片 60–175ms。

### 青岛区县机构号（1..9000 枚举得到，2026-12-02）
| 频道 | 路由 |
|---|---|
| 黄岛新闻 / 生活（+FM926 id=5） | `/xha?c=1` / `/xha?c=3`（org 默认 227） |
| 即墨新闻综合 / 生活服务 | `/xha?o=221&n=综合频道` / `n=生活服务`（生活上游 404） |
| 平度新闻 / 生活 | `/xha?o=45&n=综合频道` / `n=生活服务` |
| 崂山电视台 | `/xha?o=295&n=崂山` |
| 莱西综合 / 生活 | `/xha?o=253&n=莱西综合` / `n=莱西生活` |
| 李沧 | 上游 404（与 APK 列表消失一致）→ **已从 CH 删除** |
| 胶州新闻 / 生活 | `/xha?o=305&c=1` / `&c=3`（机构名是「综合频道/生活频道」，不带“胶州”字样，枚举时靠名字匹配会漏） |

### 改动
- `main.js`：`XHA_API` / `XHA_CACHE` / `_xhaResolve(org,key)` / `serveXha`，路由 `GET /xha?o=<org>&n=<名字片段|id>`：
  拉官方接口取 stream → 302 到 `/proxy?u=<stream>`（缓存 60s）。`n` 支持频道 id 或频道名片段。
- `tv_ui.html`：黄岛新闻/生活、即墨×2、平度×2、崂山、莱西×2 全部改为单源 `/xha?...`（死源移除，单源不走 /probe）；
  李沧频道整条删除。
- 打包：`dist\win-unpacked\NetworkTV.exe`（21:08:14），asar 已确认 `/xha`、`o=221/295/253/305` 均在，`sdqdlc1` 已消失。
- 改动**未提交 git**。

### 验证（打包版 `tools\_cdp_play.js`）
- 青岛黄岛新闻 40s：起播 2s / 36 播放 / 0 卡顿 / 0 错误
- 青岛黄岛生活 20s、青岛莱西生活 20s：起播 2s / 0 卡顿 / 0 错误
- 青岛崂山电视台 dev 60s：起播 2s / 55 播放 / 0 卡顿 / 0 错误（首次 25s 测试曾触发一次 bufferAppendError 转码，长测稳定）
- 青岛莱西综合 dev 25s：起播 2s / 22 播放 / 0 卡顿 / 0 错误
- 青岛胶州新闻 25s：起播 2s / 22 播放 / 0 卡顿 / 0 错误
- 青岛胶州生活 25s：起播 2s / 21 播放 / 1 卡顿（恢复）/ 0 错误
- 青岛即墨新闻综合 20s：起播 5s / 15 播放 / 1 卡顿（恢复）/ 0 错误
- 路由批量检查：黄岛×2、即墨新闻、平度×2、崂山、莱西×2、胶州×2 均 302→200 `#EXTM3U`；即墨生活、李沧 502（上游 404）。

### 遗留
- 即墨生活上游 404（路由保留，恢复后自动可用）。
- 长时间挂播（数小时）下 `wsSession` 是否会过期未验证；若中途断流，热重开频道即可重新签发。

---

## 10.2 APK 的源解析机制（2026-12-02 21:00）

用户的投影仪装的就是 `E:\1.1.5.apk.1`，它能播胶州/崂山/莱西，说明 `v.91kds.com/...&pwd=jsdecode` 在客户端会被重写。链路已完整还原：

1. `org/fungo/feature_jsparser/UrlParser.parse()`：对 `pwd=jsdecode` 的源调用 JS 解析器（WebView 执行）。
2. JS 插件清单：`http://nowtv.xiaoyouzb.cn/list_android_js_meta_v2.php?version=4.1.6`；插件体在 `http://tvnow-pic.xiaoyouzb.net/app_js_new/encrypt_*.js`。
   解密算法：base64 → 每字节 `(b-1)&0xff` → 再 base64 → 去掉 SALT `com.yuntu.a8.info.encrypt`。
3. `encrypt_yt_source_root.js` 把 `pwd=jsdecode` 分派给 `replay.js` 的 `kdsLiveParsePlay`：
   - 取 `http://tvnow-pic.xiaoyouzb.net/00000091host/1.json`（host/key1/key2/num1/num2/app/version/mac/ev）；
   - `v.91kds.com/b7` → `host/key1+num1`（`c7` → `host/key2+num2`），删掉 `&pwd=jsdecode`；
   - 追加 `app/version/mac/nwtime/sign/ev`，`sign=md5(id+app+salt+version+mac+nwtime+ev)`，salt=`ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu`；
   - 拼出的地址会 302 到 `alivealone302.litenews.cn`（与 /xha 同一个后端）。
4. 实测：黄岛×2、胶州×2 经该算法均 200；即墨生活、李沧即使走该专线仍 404 → 上游确实下线，与是否走 APK 无关。
   李沧的第 1 个源是 `sddft://qdlc`（from `http://tv.wasu.cn`），APK 里该频道被过滤掉也与此吻合。

> 结论：胶州频道已用 litenews org 305 接入（比 91专线更直接，未引入额外路由）；即墨生活两台接口都返回 404，属于源侧问题。

---

## 10.3 山东全省频道批量接入（2026-12-02 21:40）

### 做法
- 云图山东列表：`/channel/get_df_channel_by_province?province=山东` → **233 个**频道（含 8 个省级、5 个济南、220 个地市/区县）。
- 新路由 `GET /yt?id=<tvId>`（main.js）：
  1. 拉云图 `get_channel_source`（签名 `md5("fungolive"+nwtime)`，data 需去前 2 字符并删第 20 位后 base64 解码）；
  2. 源是 `91kds...&pwd=jsdecode` → 走官方「91专线」重写 + 签名（`tvnow-pic/00000091host/1.json`）；
  3. 其它 `http(s)://` 源直接透传；`sddft://`/`tvnow://` 等自定义 scheme 跳过；
  4. 302 到 `/proxy?u=<play>`，交给现有代理做清单重写。
- **逐个实测**：主清单 → 变体 → 实拉一个分片（FIL 首字节 0x47 才通过），152/233 可用（81 个上游已死）。
- 写入 CH：
  - **新增 140 个**（全部 `山东` 分类，源 `http://127.0.0.1:8321/yt?id=<tvId>`）；
  - **重复 12 个**中，仅 `潍坊新闻综合`、`烟台新闻综合`（原源是别的后端）追加 `/yt` 作为第二源；
    另外 10 个（黄岛×2/即墨×2/胶州×2/莱西×2/崂山/平度×2 中的同源项）本身就走 `/xha` 同后端，跳过不重复加。
  - 李沧、沾化、东阿、东平、岱岳、莘县、济铁、东昌、临清、宁津、安丘民生、临沂个别等 81 个上游 404，未加入。

### 注意
- CH 数组末尾是 ` ]]`（最后一个条目与数组共用收尾），批量插入时必须先闭合上一个条目 ` ],`，再补 ` ];`，否则会把新条目塞进最后一个频道里（已踩过）。
- 打包：`dist\win-unpacked\NetworkTV.exe`（21:5x），asar 已含 `/yt?id=` 与 140 条新频道。

### 验证（打包版）
- 潍坊生活 18/20s、章丘综合 17/20s、荣成综合 17/20s、文登电视一套 21/25s：0 错误。
- 潍坊新闻综合（第二源，走 ffmpeg 转码）17/20s 0 卡顿。
- 烟台新闻综合（第二源）15/20s 1 卡顿。
- 青岛黄岛新闻（保持单源不探测）16/20s 0 卡顿 0 错误。

---

## 10.4 CCTV-6 官网不可播时的回退修复（2026-12-02 23:0x）

### 根因
- CCTV-6 官方页 `tv.cctv.com/live/cctv6/` 正常加载，`#player video` 存在但 `readyState=0`，页面文案是
  **「本时段节目暂时无法播放，请移至移动端观看」**。
- `tv_preload.js` 的坏文案正则只匹配「暂不支持播放该视频内容…」等旧文案，没覆盖这句；同时 video 元素存在且 `error=null`，
  于是 `ntv-offfail` 永远不发，主界面就一直停在官方页。

### 修复
- [tv_preload.js](file:///G:/Home%20PC/NetworkTV/tv_preload.js#L37)：坏文案新增 `本时段节目暂时无法播放|请移至移动端观看|节目暂时无法播放`；判定窗口 10s→5s。
- [tv_ui.html](file:///G:/Home%20PC/NetworkTV/tv_ui.html#L7536-L7547)：`offFail()` 回退时跳过 `183.237.95.108` 这类必须 ffmpeg 重编码的源，
  直接选可硬解的普通源（CCTV-6 → `110.72.84.44`），避免回退后还要转码、起播 29s 的问题。

### 验证
- 打包版 CCTV-6：7s 判定失败 → 自动切源#2，约 15s 出画面，缓冲 18–23s，0 错误（探测脚本因起播>10s 标 ❌，实际播放正常）。
- 回归 CCTV-13：官方 webview 内 `readyState=4 / 1280×720 / paused=false`，未受影响。
- 其它央视台若官方页出现同类文案，会自动走同一回退；`S.offFail` 在每次 `play(i)` 时重置，不会污染后续频道。

---

## 10.5 CCTV-9 / CCTV-14 官方页 ID 修正（2026-12-02 23:4x）

### 根因
- OFF_NAME 里 `CCTV-9 -> cctv9` 但官方实际路径是 **`cctvjilu`**；`cctv9` 返回 403，webview 被带到
  `https://www.cctv.com/index.shtml` 首页。首页里还有一个无关的 promo `<video>`（rs=0/paused/error=null），
  所以「无 video」规则不触发，节目一直黑屏。
- `CCTV-14 -> cctv14` 返回 404（正确是 **`cctvchild`**）。

### 修复
- [tv_ui.html](file:///G:/Home%20PC/NetworkTV/tv_ui.html#L7511)：`CCTV-9/CCTV-9 (576i) -> cctvjilu`，`CCTV-14 -> cctvchild`。
- [tv_preload.js](file:///G:/Home%20PC/NetworkTV/tv_preload.js#L40-L43)：5s 后若页面已 `complete` 但 URL 不在
  `tv.cctv.com/live/` 下（403/404 被重定向到首页），直接发 `ntv-offfail` 回退普通源。

### 验证（打包版，webview 内实测）
```
CCTV-9   -> tv.cctv.com/live/cctvjilu/  rs=4 paused=false 1280×720
CCTV-9 (576i) -> 同上
CCTV-14  -> tv.cctv.com/live/cctvchild/ rs=4 paused=false 1280×720
CCTV-13  -> 回归正常（cctv13，rs=4）
```

---

## 10.6 广东频道复核：番禺综合（HTTP-FLV）接入（2026-12-03 08:5x）

### 结论修正
- 之前的「广东只有 3 条可用且都已有」不准确：可用的是 **中山综合、汕尾综合、番禺综合**，
  其中中山/汕尾在应用里已有，**番禺综合是漏掉的**。
- 漏掉原因：番禺是 `http://video.epaper.pybtv.cn:8080/live/rtmp_live_demo.flv`，纯 HTTP-FLV，
  之前的校验只认 `#EXTM3U`/TS 分片，把 FLV 判成不可用。

### 修复
- [tv_ui.html](file:///G:/Home%20PC/NetworkTV/tv_ui.html#L7290)：`needTranscode()` 增加 `.flv` 判断，FLV 直接交给 ffmpeg 转本地 HLS。
- [tv_ui.html](file:///G:/Home%20PC/NetworkTV/tv_ui.html#L2805-L2812)：新增「番禺综合」条目（广东组）。

### 验证（打包版）
```
番禺综合: 起播 5s，12/16s，转码模式，错误 0（缓冲 1–4s，首段有 1 次抖动后恢复）
中山综合: 起播 3s，18/20s，0 卡顿 0 错误（原条目不变）
```

### 其余广东条目仍不可用的原因（复测过 Referer/UA，无改善）
- 私有协议：`ytulivea://`（广东珠江）、`gztv://`（广州影视/新闻/南国都市）、`sztv://`（深圳 7 条）、`dgtv://`、`gdes://`
- 失效：珠海 403、潮州 403、湛江/揭阳 DNS 不存在、河源 404、东莞 php ECONNRESET、清远超时、中山香山 405（body 是 m3u8 但状态码 405）
- 深圳 7 条已由 `/sz` 路由覆盖，不重复添加

---

## 10.7 北京频道接入（2026-12-03 09:4x）

### 接口与验证
- `get_df_channel_by_province?province=北京` 共 **29 条**，按最新规则（HLS + HTTP-FLV + 91专线 h1/h2 + 302 跟随 + 重试）实测：
  **12 条可用**，本次新增 11 条（文山综合属云南，误入北京列表，不加）。

### 新增条目（北京组，统一走 `/yt?id=`）
```
北京文艺  90308   北京影视  95015   北京财经  90311   北京生活  95016
北京新闻  90315   北京科教  90309   卡酷少儿  90251
中国国际教育1~4  192642/192643/192644/192645（cec-tv.com.cn 直链）
```

### 过程中修掉的两个通用 bug
- [main.js](file:///G:/Home%20PC/NetworkTV/main.js#L1220-L1231)：`_kdsBuild` 的 `cfg.host` 生产环境自带 `http://`，而替换模板
  只替换 `v.91kds.com/b7`（保留原 scheme），直接拼接会得到 `http://http://...`。改为「裸主机」后由原 URL 的 scheme 补齐。
- 北京源用 `?id=` 而不是 `&id=`，校验脚本原来只解析 `&id=`，导致签名 id 为空、91专线 302 不带 Location；已兼容两种写法。
- [main.js](file:///G:/Home%20PC/NetworkTV/main.js#L1232-L1246)：`/yt` 新增 `_ytProbe`（3 次重试）后再 302 到 `/proxy`，
  规避 91专线偶发「302 无 Location」；某个源探测失败会自动换下一个源；`.flv` 源直接 302 到 `/tr`。

### 验证（打包版）
```
北京文艺       起播 2s  19/20s  0 卡顿 0 错误
北京新闻       起播 3s  21/25s  0 卡顿 0 错误
卡酷少儿       起播 2s  18/20s  0 卡顿 0 错误
中国国际教育1  起播 3s  18/20s  0 卡顿 0 错误
中国国际教育2  起播 2s  14/15s  0 卡顿 0 错误
潍坊生活（山东回归）起播 2s  13/15s  0 卡顿 0 错误
```

### 未加入的北京源
北京卫视（不在省列表，已在卫视组）、大兴/门头沟/平谷（91专线不认 id）、房山/石景山/通州/顺义（官方站 404/超时/签名过期）、
清华大学/中国气象/环球旅行/爱家购物/京视剧场/置业/书画/弈坛/早期教育（失效）、车迷频道（无源）。

---

## 11. 如何新增频道（标准流程）

### 1) 数据格式
`tv_ui.html` 里只有一张表 `var CH=[[...],[...]]`，每条固定 6 个字段：

```js
[
  "频道名",     // [0] 显示名，唯一性靠它（curIdx 用 [5] 匹配）
  "",           // [1] logo URL，空串即可
  "山东",       // [2] 分组名，左侧分类按钮按此字段自动生成
  "720p",       // [3] 显示清晰度
  "HD",         // [4] 标签 HD/SD，决定样式（qtag）
  "url1|url2"   // [5] 源，多个用 | 分隔，失败的自动轮换
]
```

- 多源：`srcList()` 按 `|` 切分；`tryNextSrc()` 环形切换未试过的源；起播前用 `/probe` 并发探测按实测 kbps 选源。
- 代理：所有 url 由 `P()` 自动包成 `http://127.0.0.1:8321/proxy?u=...`，主进程负责跟随 3xx、重写 m3u8、并发拉分片。
- 需要本地转码的源：把 host 加到 `TR_HOSTS` 或整条 URL 加到 `TR_URLS`，走 `/tr`（ffmpeg 兜底）。
- 加密源（如青岛 qtv 的 `drm/qtvNat/manifest.m3u8`）由 `main.js` 的 `qtvDecrypt/qtvSegFetch` 处理，直接填原地址即可。

### 2) 改完必做的三步
```powershell
node tools\_syntax_check.js      # inline script 语法
npm.cmd run dist                 # 打包，产物 dist\win-unpacked\NetworkTV.exe
node tools\_cdp_play.js <频道名> 30   # 真实播放器验证（非沙箱启动 electron，CDP 9222）
```
打包后可用下面命令确认新频道确实进了 asar：
```powershell
node -e "const s=require('fs').readFileSync('dist/win-unpacked/resources/app.asar').toString('utf8');console.log(s.includes('频道名'))"
```

### 3) 找源的常用路径（按成功率排序）
1. **官方站/官方 App 接口**（本例云图 `/channel/get_df_channel_by_province` + `/channel/get_channel_source`）：拿到的是 App 真正在用的地址，最可靠。
2. **公开 IPTV 清单**（gitee/jsdelivr 上的 `国内电视台*.m3u8`、`*各县电视台CDN版.txt`）：用 `https://cdn.jsdelivr.net/gh/<user>/<repo>@main/<file>` 拉取，比 raw.githubusercontent 稳。
3. 官网页面抓播放器配置（`v.iqilu.com/live/<cate>/` 这类页面里有 `_vCId`/`tcplayer` 配置）。
4. 注意运营商限制：移动 CDN（`*.iqilu.com` 的 302 系列、`150.138.8.143`）只对移动线路开放，联通/电信出口会超时或被 RST。

### 4) 逆向云图（可复现步骤）
1. 解包：`1.1.5.apk.1` 解压到临时目录，得到 `classes.dex / classes2.dex / classes3.dex`。
2. 反编译：jadx 1.5.7（带 JRE）
   `java.exe -cp jadx-gui-1.5.7-all.jar jadx.cli.JadxCLI <apk 目录> -d <输出目录> --show-bad-code`
   - 关键类：`org/fungo/fungobox/api/ContiesVideoList.java`、`ChannelSource.java`、`org/fungo/common/util/SignUtils.java`、`org/fungo/common/network/http/handler/RequestHandler.java`、`org/fungo/common/network/host/ServiceHostManager.java`
3. 取 Host：`Host.service_nowtv_new = "http://nowtv-new.xiaoyouzb.cn"`（`.cn` 已死，实测 `.net` 可用）。
4. 取签名：`nwtime=<unix 秒>`、`sign=md5("fungolive"+nwtime)`（`SignUtils.TAG_SIGN_LIVE`），作为 **query 参数** 带上；缺了返回 `code=-25 sign check error`。
5. 解响应：`RequestHandler.decodeEPG` —— 删 `data` 前 2 字符、再删下标 20 的字符，然后 base64 解码。
6. 找接口：所有 `IRequestApi.getApi()` 返回的就是真实路径（**没有 `/api` 前缀**），如 `/channel/get_df_channel_by_province`、`/channel/get_channel_source`。
7. 解 APK 内 JS 插件（`assets/js/*.js` 是加密的）：`base64 → 每字节 (b-1)&0xff → 再 base64 → 去掉 com.yuntu.a8.info.encrypt`，可得到 `other_live.js` 等解析脚本（里面能看到历史代理域名）。
8. 注意：`org.fungo.fungobox.viewmodel.PlayerViewModel.getChannelSource` 是 **native 方法**，播放逻辑在 `.so` 里，Java 层看不到；`df_live` 直接把 `sourceLabels[].source` 交给播放器，不做二次转发。

---

## 12. 轮播（Carousel）频道挖掘与接入（2026-12-03）

### 轮播识别
- 云图 `GET /channel/get_tag_list?tagId=N` 返回的频道条目里，`playType === "carouse"` 的就是轮播台。
- 扫 tagId 0–80 得 179 个轮播台；81–220 全是普通 CCTV（非轮播）。

### 取流接口（与普通频道不同）
- 普通频道走 `get_channel_source?tvId=`；**轮播不走这个接口**，返回的源不可用。
- 轮播走：`http://user.xiaoyouzb.net/p/get_current_carousel?tvId=<contentId>`
  - 返回 `{error_code, data:[{title, startTs, endTs, videos:[{tag,url}], videoHtml, tvName}]}`。
  - `videos[0].url` 是直链 m3u8，可播；`videoHtml` 为 `http://zgyj_vod/<base64>` 时是私有协议，未解（zgyj/yinhe/gitv 字符串在 so 里）。
  - 同一 tvId 每次请求返回当前正在播的节目，`videos` 里只有一集；播完要重新请求取下一集。

### main.js 新增 `/car` 路由
- `GET /car?tvId=<id>`：请求 `user.xiaoyouzb.net/p/get_current_carousel`，取 `data[0].videos[0].url`，60 秒缓存，302 到 `/proxy?u=<url>`。
- 已在 `serveProxy` 注册。

### 实测入库情况
- 扫 tagId 30（少儿 15/11）、41（财经 5/4）、42（电视剧 124/56）、46（央视栏目 29/29）→ **100 个可播**。
- 15 个 zgyj 私有协议未解；其余为 myhwcdn 域名废弃、cj1nym 网页页、403 等。
- 同名合并多源（如「三国演义」2 个 tvId）→ **98 条**，新建「轮播」分类（CATS 数组在「卫视」后加 `["轮播","轮播"]`）。
- CH 总数：970 → **1068 条**，源为 `http://127.0.0.1:8321/car?tvId=<id>`。
- 轮播 `ended` 事件：播放器监听 `ended`，自动 `playReal` 重新请求下一集。

### 未破解的私有协议
- `zgyj_vod` / `yinhe` / `gitv`：base64 编码的私有协议地址，解析逻辑在 `liblsvmp.so` 里，Java 层看不到。
- 涉及 15 个电影题材台（科幻、动作、tag15 的 6 个影视合集），暂未接入。

---

## 13. 公共选源策略 + 切台体验优化（2026-12-03）

### 山东卫视卡顿根因与修复
- 现象：解码错误式卡顿（非网络卡顿），hls.js 报 bufferAppendError。
- 山东卫视 6 源实测（见下表），公共策略会自动选 112.27.5.218（余量 0.95，1080p h264）。
- 修复：
  - `tr108` 正则加 `(0011|0131)`，0131 加入转码白名单作兜底；
  - `viaProxy` 排除 0131（代理会拖坏 m3u8）；
  - 删除上一版临时加的 `FORCE_SRC {'山东卫视':'faacts/0131_1'}`，改走公共策略。

| 源 | 分辨率 | 编码 | 实测 kbps | 需 kbps | 余量 |
|---|---|---|---|---|---|
| 183.237.95.108:9901/1051 | 解不出 | - | 10235 | 7972 | 1.28 |
| 222.169.85.8:9901/0131 | 1920x1080 | h264 | 1836 | 8300 | 0.22 |
| 183.239.248.218:8181/0131 | 1920x1080 | h264 | 6989 | 8801 | 0.79 |
| **112.27.5.218:9901/faacts/0131** | **1920x1080** | **h264** | **3094** | **3241** | **0.95** |
| 110.72.84.44:808/hls/35 | 720x576 | mpeg2 | 15311 | 6013 | 2.55 |
| 183.11.239.36:808/hls/43 | 1920x1080 | h264 | 943 | 10962 | 0.09 |

### 公共选源策略 `effScore(x, k)`
- 同画质档内按「实测 kbps ÷ 流实际需要 kbps」的**余量比**选源，而非绝对码率。
- 央视 `volcfcdn` 置顶；`218.13.138.139` 余量半价。
- 替代原来的 `effK`，保证不卡顿的前提下尽量选清晰度高的源。

### 切台名称即更新
- `play()` 进入探测阶段就设置 `nc-nm`/`nb-nm`/`nb-meta`（显示「探测源中」）、`setNowIco`，不等解码成功。
- `playReal` 用声明清晰度 `c[3]` 而非 `realRes()`。
- 新增 `video 'playing'` 监听，出画面后回填真实分辨率。

---

## 14. 当前未跟踪文件（未入库）

| 文件 | 大小 | 说明 | 建议 |
|---|---|---|---|
| `1.1.5.apk.1` | 26MB | 全聚合 APK（云图源逆向参考），非代码 | 不入库（二进制，体积大） |
| `_gen_huayu.py` | 948B | 一次性 m3u 生成脚本（依赖已 ignore 的 `_new_ok.json`） | 可选；非当前轮播工作所需 |

---

## 15. 遗留 / 后续

1. **zgyj/yinhe 私有协议解析**：15 个电影题材台（科幻、动作、tag15 的 6 个影视合集），解析逻辑在 `liblsvmp.so`，需逆向 so 或抓包 APK 实际请求。
2. **RTHK TV 31 源 403**：是否删除待用户确认。
3. **110.72 节点未知编号未命名**：补充标识。
4. **全聚合 1448 个常规频道**：仍有约 400 个未入库（用户未要求，留作长期）。
5. **山东卫视兜底**：若 112.27 仍卡，考虑把 `faacts/0131` 切成 720p 转码（保持 16:9）。
6. **未 push**：本地 2 个 commit（`4015c75` 央视官方页、`38f8549` 轮播），需用户确认后 push。


---

## 16. 轮播/直播“乱跳、转圈后跳回已看片段”（2026-12-06，进行中）

### 现象
用户反馈：播一段后屏幕转圈，随后跳到之前播过的片段；**直播频道也有同样现象**。
用户判断：“判断不出播放顺序，卡顿时就乱序了”，并追问“取的片段有没有序号”。

### 已提交修复 `ab3d4cc`（只覆盖轮播的一部分路径）
根因：轮播是有限 VOD（cut + ENDLIST），但卡顿恢复逻辑按直播设计：
1. `[tv_ui.html:9706]` 往回 seek 到缓冲起点 `bs+0.2`；
2. `[tv_ui.html:9711]` `hls.startLoad(-1)`，VOD 下 `-1` = 列表 0 秒 = 从 cut 起点重播；
3. `sameSourceReload` 重建时命中 60s `CAR_CACHE`，拿到旧 `offsetTs` 重播。

修复：
- 新增 `isCarousel()` / `carReload()`；卡顿计时器对轮播走 VOD 安全恢复：不往回 seek，`startLoad(ct)` 续载；
- `sameSourceReload` / `video error` / `ended` 轮播路由到 `carReload`；
- `carReload`/`ended` 置 `S._carFresh`，`playReal` 给 `/car` URL 追加 `_fresh=<ts>`；
- `main.js` `serveCar` 识别 `_fresh` 后删除 `CAR_CACHE`，重建时重新取当前 `offsetTs`。

已验证（CDP 真实播放）：
| 场景 | 频道 | 结果 |
|---|---|---|
| 正常 120s | 花千骨 | ct 734→852，0 回跳，0 卡顿（97s 有 1 次 fragLoadError 后恢复） |
| 正常 45s + ended | 奔腾年代 | 0 回跳；`[ended] 轮播续播` 后新片段 ct 618→662 |
| 注入 stall | 奔腾年代 | `[stall-car] 续载` 触发，ct 631→640，0 回跳 |

### 本轮新查到的关键事实（未修）
1. **分片序号是有的**：抓 4 个直播台的代理输出（`tools/_pl_diag.js`），`#EXT-X-MEDIA-SEQUENCE` 均正常保留、分片 URI 唯一，
   未发现代理抹掉序号的证据。但 4 秒内窗口未滚动，**“窗口滚动时序号是否同步推进”尚未实测**。
2. **奔腾年代被 hls.js 判成直播**：实测 `hls.levels[0].details = {live:true, startSN:0}`。
   说明当时拿到的轮播列表**没有 ENDLIST**（`cut`+VOD 分支未生效），hls.js 按直播周期性刷新列表 → 可解释“转圈后跳回”。
   在该会话调用 `hls.startLoad(-1)` 未回跳（ct 772→786，符合 live 语义），验证脚本 `tools/_car_startload_test.js`。
3. 因此“轮播一律按 VOD 处理”这个前提不成立，需要按实际拿到的列表判断。

### 尚未验证的可疑点（按可能性排序）
- **轮播源有时不带 ENDLIST** → 被当直播刷新（已测到 `live:true`），需查 `_carResolve` 返回的 m3u8 与 `/proxy?cut=` 的实际输出；
- `[still]` 停播检测：静止画面累计 6×4s=24s 即判停播并换源 → 换源后位置“跳了”（直播/轮播都会中）；
- `[fb]` 低帧率兜底、`offFail`、`tryNextSrc` 等路径重进轮播时未带 `_fresh` → 命中旧 offset；
- 直播侧：`PL_LINEAGE` 后端切换插 `#EXT-X-DISCONTINUITY`、`PL_CACHE` 5s 旧列表、多连接分片拼接；
- `SEG_CACHE` 读取（`segCacheGet`）不检查缓存年龄（写入时 180s 清理），若存在“同名滚动分片”源会喂旧内容。

### 诊断工具（新增，未提交）
| 工具 | 用途 |
|---|---|
| `tools/_pl_diag.js` | 抽样多个直播台，打印代理输出列表的 MEDIA-SEQUENCE / 分片唯一性 / 4s 后是否推进 |
| `tools/_car_startload_test.js` | 轮播播放中调用 `hls.startLoad(-1)`，验证是否回跳、并打印 `details.live/startSN` |
| `tools/_live_watch.js` | 直播长跑监控：逐秒采样 ct/缓冲/SN/startSN/live/源号，抓回跳瞬间并输出前后状态与最近日志 |

### 下一步
1. **待用户确认实际乱跳的是哪个直播台**，用 `_live_watch.js <台名> 200` 抓现场（ct 回跳时的 SN/startSN/live/源切换 + `[disc]/[still]/[stall]` 日志）。
2. 根据证据修复：
   - 列表被当直播 → 轮播 `/car` 输出强制补 `#EXT-X-PLAYLIST-TYPE:VOD` + `#EXT-X-ENDLIST`（保留 MEDIA-SEQUENCE）；
   - `[still]` 误判 → 提高判定时长/差异阈值，或轮播禁用停播换源；
   - 同名分片/缓存老化 → `segCacheGet` 增加年龄校验，或对无序号列表合成序号。
3. 修复后仍按 §6 判定：`播放率 >= 60% && 卡顿 <= 1 && hls 错误 == 0`，并覆盖“跳变窗口”长测。

### 2026-12-06 第二轮根因定位与修复（`d1be92f`，已打包）

**用户补充**：央视（官方页与备用 IPTV 源）都正常；其他卫视/地方台只要卡顿就乱跳；
1080p 源刚播几秒正常，随后黑屏或很久后提示不可用；示例频道「青岛平度新闻」。

**代码路径澄清**：只有央视**官方页**走 `<webview>`（`showOff`，[tv_ui.html:10183](file:///g:/Home%20PC/NetworkTV/tv_ui.html#L10183)）；
官方页失败回退（`offFail`）后的备用源与地方台**同一条 hls.js / 本地转码路径**。所以问题不在 webview，而在我们的自救逻辑。

**打包版实测复现（修复前）**：`_live_watch.js 青岛平度新闻`
```
t=13s ⏩ 前跳 3.92 -> 9.98      （stall 恢复 currentTime=be-0.8）
t=19s ⚠️ 回跳 14.94 -> 0.30    （同一恢复按 bs+0.2 拉回缓冲头）
t=37s ⚠️ 回跳 34.86 -> 14.29   （无 [stall] 日志，PL_CACHE 过期导致时间轴重置）
t=110s ⚠️ 回跳 109.27 -> 88.28
```
`[play] finalUrl` 日志确认源是 `alivealone302.litenews.cn/45/.../playlist.m3u8`，
列表只有 **3 个分片 × 约 1 秒 = 3 秒滑动窗口**。

**三个真因与修复**：
1. `PL_CACHE` 缓存 5s > 源窗口 3s：播放器每秒刷新却拿到最多过期 5s 的列表（整窗都已播完）→ hls.js 重置时间轴 → ct 跳回窗口头。
   修复：[main.js:986](file:///g:/Home%20PC/NetworkTV/main.js#L986) TTL 5s → 0.9s（仅保留并发去重）。
2. 卡顿恢复主动 seek：`currentTime=be-0.8`（前跳）、`bs+0.2`（多区间时 bs≈0 → 回跳开头）、`startLoad(-1)`。
   修复：[tv_ui.html:9714](file:///g:/Home%20PC/NetworkTV/tv_ui.html#L9714) 改为只续载 `startLoad(ct)`，不 seek、不换源；
   换源挪到同源重建无效（`recovCount>=4`）之后。
3. 1080p 低帧率自动转码：fps<18 连续 3 次 → `startTranscode` 先 `pause+load`（黑屏），
   本地 ffmpeg 喂不动 1080p → `finishTrFail` 提示“转码无输出·源不可用”。
   修复：[tv_ui.html:9955](file:///g:/Home%20PC/NetworkTV/tv_ui.html#L9955) 取消该自动转码，只记日志。
   另加 `FRAG_LOADED` 清零 `netRetry`，避免偶发错误累计触发强制转码/换源；
   `[still]` 判定 diff 0.8→0.45、6→10 次，降低静止画面误判换源。

**验证（dev，修复后）**：
- 青岛平度新闻 200s：0 回跳（修复前 19/37/110s 各一次），1920×1080@25，缓冲 2.3–4.7s，SN 正常推进；
- 青岛平度新闻：暂停 7s 模拟卡顿，恢复后 ct 10.8→18→38 单调，无回跳；
- 山东卫视 130s：走**转码模式**，`restartTr` 重启 ffmpeg 时输出从 0 开始（t=51s ct 11→0，黑屏约 40s），
  这是转码路径固有问题，**未修**。

**遗留（下一步）**：
1. 转码模式（`TR_HOSTS`/`TR_URLS`）卡顿重启 `restartTr` 会重置输出到 0：
   可考虑延长重启宽限期、复用旧 ffmpeg 会话，或对可硬解的源移出转码名单（参考此前 21 个误判源的排除清单）。
2. 轮播源仍可能被 hls.js 判成 live（`details.live=true`，列表无 ENDLIST），需在 `/car` 输出端核对并强制 VOD 标记。
3. 打包产物已含本轮修复：`dist\win-unpacked\NetworkTV.exe`（2026-12-06）。

---

## 17. 2026-12-14 现状校准与缺陷修复

### 17.1 代码现状（文档此前落后于此）

- 分支 `feat/cloud-sync`，最新提交仍是 `04772cd`（2026-12-06）；**12-12～12-13 有一批未提交改动**（`tv_ui.html` / `main.js` / `channel_sync.js` / `tools/_cdp_play.js`），打包产物 `dist\win-unpacked\NetworkTV.exe`（12-13 23:14）已包含这些改动，代码与最后一次提交不一致。
- 这批改动之前**没有写进任何项目记录**，本次补记如下：
  1. 频道源随云图同步重排（删除 `183.237.95.108` 一批节点、部分频道改走 `110.72.84.*` / `218.13.138.139`）。
  2. 播放端新增**加权卡顿计分 + 慢速阶梯 + 源冷却**：60s 窗口内 4 次或 6 分触发；顺序为「同源降码率转码 → 换源」；`unstable` 一次记 2 笔，同源累计 4 笔判死 30 分钟，其余源 90s 起指数退避。
  3. `main.js` 转码档：`trSmoothHost`（降码率档）改为 720p/1500k；MPEG-2 源探测窗口从 2M 降到 `500k/400k`；`183.239.248.218` tsfile 与 `183.11.239.36` hls 去掉 `-reconnect_at_eof`；转码经代理 12s 无分片自动改直连（`pipeWatch`）。
  4. 代理：上游明确 4xx（403/404/410）原样透传，让播放端立即判该源失效；`/car` 始终带 `cut`（含 0）以强制 VOD 标记。
  5. `channel_sync.js`：复核从「只查失败过的」改为「失败必查 + 每月轮转 40 条」，单流源用中间分片实测码率，避免轮播源码率记 0 被当成低质剔除。

### 17.2 本轮修复的缺陷（均有实测证据）

| # | 缺陷 | 位置 | 修复 |
|---|---|---|---|
| 1 | 卡顿计分 60s 窗口按「首次卡顿」计时，合并事件只更新 `lt` 不更新 `t`，持续抽动超过 60s 就把攒的分整段丢掉 | `tv_ui.html` `stallScore()` | 窗口改用 `e.lt||e.t`；实测同一事件由「1 次/2 分（不触发）」变为「1 次/7 分（触发）」 |
| 2 | 转码模式卡顿达标后换源失败（单源/其余源冷却）时什么都不做，且分数已清零 → 永久空转 | `tv_ui.html` `stallScore()` | 换源失败后先续载，连续多次再 `restartTr()`；实测输出 `转码中无备源可切 → 续载 #N` |
| 3 | `/tr` 复用会话只比对 URL，忽略 `smooth/force`，会用旧参数产物（降码率不生效 / copy 输出无视频轨） | `main.js` `ensureTrSession()` | 记录并比对实际生效参数，不一致则重建会话；实测同一源 `tr1→tr2→tr2→tr3` 并打印 `[tr] 转码参数变化` |
| 4 | 进台复用只认「上次是 #0」，上次在 #4 播稳也会被丢弃，重进台从 #1 重新踩坑 | `tv_ui.html` `play()` | 允许复用任意上次可用源（60s 内 + 不在坏源/冷却表）；实测 `[src] 复用上次可用源 #4`，9s 时已在源 #4 播放 |
| 5 | `/probe` 不跟随嵌套 master，咪咕这类第一层是 `#EXT-X-STREAM-INF` 的源把 variant 当分片下载 → 判成 `not-media`（可用源被误判死） | `main.js` `probeOne()` | 按「分辨率优先、其次带宽」跟进一层 variant 再测速；实测咪咕源由 `not-media` 变为 `854×480 / 12156kbps / need 1124` |
| 6 | `/probe` 的 tier 缺了 `STRATEGY.md` 规定的健康度 α 纠偏，只看分辨率档 | `tv_ui.html` `chooseSrc()` | α<1 档位 +1.5；多连节点（183.239/218.13/110.72/222.169）单连探测值按 2.2 倍折算 |
| 7 | 卡顿达标后对**本机代理源**（`/migu`、`/car` 等）也做「同源降码率」：等于把已经多路预取的流再套一层 ffmpeg 转码，白等几十秒黑屏；非 smooth 档还会走 `-c:v copy` 丢视频轨 → 这就是「到了咪咕还卡、最后一直转圈」 | `tv_ui.html` `stallScore()` / `slowLadder()` / `[fb]` 低帧兜底 | 新增 `isLocalSrc()`，本机代理源一律跳过转码这一级，直接换源/同源续播 |
| 8 | 转码模式下 video 元素 `error` 事件什么都不做，转码栈死掉后只能干转圈 | `tv_ui.html` `video error` 处理 | 转码模式改为 `restartTr()`（与直连模式的 `sameSourceReload()` 对应） |
| 9 | 转码起播慢时（吉林卫视 #1 要 30~55s）没有「免转码备源抢跑」，用户看到的就是长时间转圈 | `tv_ui.html` `startTranscode()` | 新增 22s 计时：转码无画面且存在免转码备源（`hasDirectAlt()`）→ 先换过去；无备源保持原看门狗 |

> 17.2 的 7~9 是本次「吉林卫视到了咪咕还卡」问题修复：实测 `migu` 直连源被注入一次达标卡顿后，不再启动转码，`[stall] 卡顿分达标 → 换备源` → 同源续播，约 5s 恢复；吉林卫视整体切到咪咕的时间由 42~55s 降到 **27s**，之后 25fps / 缓冲 24~29s 稳定。

### 17.3 回归验证（CDP 真实播放，2026-12-14）

| 场景 | 结果 |
|---|---|
| 河南卫视 150s | 转码 #1，3s 出画面，ct `0→143.8` 单调，0 回跳，108s 一次 1.9s 卡顿自愈 |
| 河南卫视 重进台 | `复用上次可用源 #4`（咪咕），9s 时 ct=73.5、854×480，不再从不可用首源重来 |
| 山东卫视 56s | 播放 53/56s，0 回跳 0 卡顿 |
| 东方卫视 40s | 播放 30/40s（前 10s 起播），0 回跳，源 #1 不变 |
| 湖南卫视 56s | 与修复前一致：#1 转码 26s 无输出 → 换 #2（源本身问题，无新增异常） |
| `/tr` 参数 | 参数变化重建、同参复用，符合预期 |

### 17.4 仍存在的已知问题（未修，需单独决策）

1. **选源不做进台前探测**：`chooseSrc()` 只要首源不在坏源/死源表就直接返回 #0（质量优先），与 `STRATEGY.md` 早期「先 /probe 再选」的描述不一致；probe 只在首源全被判坏时兜底。河南卫视此前每次重走首源 15s 起播等待即由此导致，现由「learned forceTr + lastGood 复用」缓解。
2. **转码模式重启归零**：`restartTr` 复用旧会话可避免（已实现），但会话彻底失败后新会话仍从 0 起播（黑屏约 40s）。
3. **湖南卫视 #1**：`218.13.138.139/0128_1` 转码 26s 无输出被换源，属源侧问题。
4. `docs/STRATEGY.md` 的旧结论（画幅永不变、MPEG-2 探测窗口 2M）已被 12-13 的改动替代，见该文档末尾「2026-12-14 勘误」。







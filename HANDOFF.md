# NetworkTV 项目状态交接（Handoff）

## 0.27 2026-12-27 修复「一直转圈、也不报连不上」（山东乳山/文登/高密报障）

**现象**（用户报）：山东的乳山、文登、高密等频道一直转圈，也不提示连不上。

**先排除源的问题**——这些台全是 `127.0.0.1:8321/yt?id=` 单源，逐层跟进全部正常：
```
/yt?id=191689    → 302 → /proxy?u=http://121.199.48.54/live1/iqilu.m3u8?id=sdwhrs1…&ev=20260214
iqilu            → 302 → https://alivealone302.litenews.cn/143/…/playlist.m3u8   (master, 7.9Mbps)
子流             → 200，media playlist，窗口仅 2 片
中间分片         → 200，4.0MB，441ms
```
即 **iqilu/litenews 家族正常**（与 §0.19 记录的 iqilu 404 不同批次）。

> **`ev=20260214` 不是过期时间**（易误判，实测澄清）：
> - 原样 `ev=20260214` → **302** 正常跳转；
> - 改成 `ev=20200101` 或**删掉** `ev` → 200 且内容是 `sign error`；
> - 说明 `ev` 是**签名因子**（参与 sign 计算），长得像日期而已，不要试图改写或据它判断是否过期；
> - 真正的时间参数是 `nwtime`：`1798463456` = **2026/12/28 21:10:56**（当天），签名是新鲜的。
> - `/yt` 每次现取 `nwtime+sign+ev` 整套，云图轮换时会自动跟随，无需手工处理。
实机实测：乳山新闻综合 2s 起播 59/60s、高密新闻 40/41s、高密党建农科 40/41s、
文登电视一套 6s 起播 35/41s（2 次轻微卡顿）——**台本身能播**。

**真正的机制缺陷**：起播阶段「同源降码率 → 转码 → 换源」三级各自计时，没有跨源总上限：
- `slowStart`（`/yt` 源 30s 无画面）→ 主动转码 → 转码 watchdog 75s；
- 转码不成 → `slowLadder` → 换源，`playReal` 重置全部计时 → 下一源又从头走 30s + 75s；
- 单源频道（如乳山）换源立即失败，但前两级已经把时间吃满，
  一轮 105s 起步；多源频道还要乘上源数量。
表现就是「一直转圈，也不报连不上」。

**修复**：`slowLadder()` 开头加**跨源总时长守卫**：
- 用 `S.chainT0`（只在用户主动进台 `play(i)` 时重置，换源不清）累计；
- 单源频道 50s、多源频道 75s 仍未 `playStarted` → 直接 `srcDeadNotice('chain_timeout')` 判死并提示；
- `armAutoRecover` 对 `chain_timeout` 只自动重试 **1 次**（喂不动不同于瞬断，不该反复转圈），
  其余原因仍为 3 次。

**验证（打包版 + CDP）**：
```
[play] 乳山新闻综合 http://127.0.0.1:8321/yt?id=191689   → 7s 内正常起播 ct=5
（注入 chainT0 回拨 60s 后调用 slowLadder）
[ladder] 起播累计 60s 无画面 → 判死
[dead] 乳山新闻综合 全部 1 路源无响应 reason=chain_timeout
[recover] 全部源失效（chain_timeout）→ 6s 后自动重进（第 1 次）
```
界面提示为「源不可用 · 乳山新闻综合 … 1 路源均无响应」，不再无限转圈。

**附带说明**：报障当时应用进程实际已退出（本轮多次重新打包强杀所致，8321 仅剩 TIME_WAIT 无监听），
那一次「转圈」有环境因素；但上面这个「无总时长上限」是真实缺陷，已修。

---

## 0.26 2026-12-27 修复「切换源失败后必须重新进入」（CCTV-1 报障）

**现象**（用户报）：CCTV-1 切换源时失败，重新进入频道才成功。

**根因**：`S._allDead` 是**永久锁**。
- 置位点：`srcDeadNotice()`（所有源试完）、watchdog 超时/重试超限分支；
- 一旦置位，`tryNextSrc()` 首行 `if(S._allDead)return false`、`slowLadder()` 首行同样短路、
  `startWatchdog()` 里 `if(S._allDead){clearInterval; return}`，**所有自动恢复路径全部关闭**；
- 只有重新 `play(i)` 能恢复，因为 `playReal()` 会把 `_allDead / _errShown / netRetry /
  srcTried / trMode` 全部重置，并重跑 `chooseSrc()` 预检选源。

CCTV-1 恰好最容易踩中：4 路源里 3 路（`110.72.84.64/44:808/hls/54`、`183.11.239.36:808/hls/19`）
命中 `needTranscode`，转码源起播慢（watchdog 转码阈值 75s），一轮换源下来
`srcTried` 耗尽 → `srcDeadNotice` → 永久停在「源不可用」。

**修复**：新增 `armAutoRecover(reason)`，把「用户手动重进」自动化。
- 在 `srcDeadNotice()` 与 watchdog 两个失败分支置 `_allDead=1` 后调用；
- 6s / 12s / 18s 各重试一次，触发前校验「仍在同一频道 + 仍 `_allDead` + 仍在 player 屏」，
  用户已换台/退出则放弃；`stop()` 里 `clearTimeout(_arT)`；
- 一分钟窗口外的失败重新计数，避免一次误判把某台永久锁在「不再重试」；
- `_arN>=3` 后停止，真正全死的台仍然只提示、不无限转圈。

**验证（打包版 + CDP 注入）**：
```
[play] CCTV-1 http://110.72.84.64:808/hls/54/index.m3u8
[play] -> official webview cctv1
[recover] 全部源失效（selftest）→ 6s 后自动重进（第 1 次）
[recover] 自动重进 CCTV-1
[play] CCTV-1 ...
```
注入 `_allDead=1` 后第 6 秒 `_allDead` 被 `playReal` 复位，自动重进生效。

---

## 0.25 2026-12-27 破解 4K 专区全量接口（新增 192 条 1080p；接入自动更新）

### 限制是怎么解决的
此前判断「4K 专区首页只挂 5 部、无全量接口」是**错的**——接口存在，只是**藏在页面 JS 里**，且必须带对参数：

```
https://api.cntv.cn/NewVideo/getLastVideoList4K
  ?serviceId=cctv4k          ← 缺这个 → errcode 1100 拒绝访问
  &cid=CHAL1558416868484111  ← 栏目 id，不是详情页里的 PAGE... 那个 column_id
  &p=1&n=50&t=jsonp&cb=Callback
```
- 直连 `api.cntv.cn` 裸调会被拒（errcode 1100），原因是缺 serviceId/cid，不是签名；
- `column_id = PAGEhIHJgxG9V3uhSlEUeOwY190521` 是**详情页**的栏目，不能用于列表接口；
- 正确做法：无头 Edge 打开 `tv.cctv.com/4K/index.shtml`，抓页面自己发的 XHR，才暴露上面这条 URL。

返回结构：每条形如**一个节目（专辑）**，关键字段 `last_video.guid` = 最新一集的 4000 档 id，
`ep_count` = 集数，`fc`/`sc` = 大类/子类。

### 规模与实测
- 全量 **211 个节目**（`data.total`），分页 p=1..6 取完；
- 逐个探 `asp/hls/4000/<guid>/4000.m3u8`：**211/211 = 200 且 #EXTM3U**；
- ffprobe：`h264 High 1920x1080 25fps`，非 2160p（该档是 1080p，名字叫 4K 专区而已）；
- 实机抽测 7 个：雪莲花盛开的地方 37/41s、国家记忆 33/36s、美丽中国自然 29/30s、
  爱拼会赢 26/30s、考古公开课 28/30s、绝境铸剑 41/46s、大秦赋 38/41s —— 6 个全绿；
  **文脉春秋·历史文化名城篇** 两次均卡（16s 起播、8 次卡顿），ffprobe 同源同规格
  （1920x1080），判定为该节目 CDN 节点慢，非源无效，条目保留。

### 入库
CH **1244 → 1436**，新增 **192 条**（211 减去与既有同名/已入的 19 条）：

| 分类 | 新增 |
|---|---|
| 纪录片 | 93 |
| 都市生活 | 28 |
| 年代岁月 | 21 |
| 军旅战争 | 17 |
| 其他 | 12 |
| 综艺 | 10 |
| 儿童动画 | 8 |
| 央视大剧 | 2 |
| 古装剧情 | 1 |

性质：每条是**该节目的最新一集**（`last_video`），播完结束，不是整剧连播。

### 自动更新已接入（channel_sync.js）
用户问「为什么自动更新没加上」——因为 `scanCatalog()` 只扫云图目录，**4K 专区根本不在其数据源内**。
本次补齐三处：
1. `scanCntv4k()`：拉全量节目 → 每节目取 `last_video.guid` → 生成 `{id: guid, name, cat, quality:'1080p', src}`；
   `cntv4kCat(fc, sc)` 做分类映射（纪录片/科教/新闻→纪录片；动画/青少→儿童动画；特别节目按子类拆）。
2. `runSync()` 内新增一段：与 CH 既有名字、本轮新增、上轮补丁三方去重后，`probe4k()` 并发 6 验证，
   通过者直接并入 `newAdded`。
3. **关键防误杀**：`keptPrev` 重核循环里，凡 `src` 含 `/asp/hls/4000/` 的条目改走 `probe4k()`；
   否则 `probeQuality()` 的 ffmpeg 8s 超时会把这类单流 media playlist 误判降质、下轮全部剔除。
4. 补丁条目用 **guid 当 `id`**：界面 `applyChannelPatch` 要求 `a.id` 存在，
   而 `idOf()` 只从 `tvId=` 取 id，guid 不会和数字 tvId 冲突，靠 `names` 完成去重。

周期仍为**每月一次**（`lastMonth` 门控）；想立即重跑用 `runSync({force:true})`。

---

## 0.24 2026-12-27 新增 13 部 1080p 资源（CNTV 4K 专区）

CH **1231 → 1244**。全部为 `asp/hls/4000/` 未加密 1920×1080，写入后 13/13 探测 200。

| 频道 | 分类 | guid |
|---|---|---|
| 绝境铸剑 | 军旅战争 | 2294a1d4f1ec4bef88e01d97b779b1ed |
| 雪莲花盛开的地方 | 年代岁月 | 0ea06d82f3f442f7b9beadcf5d6224e4 |
| 爱拼会赢 | 年代岁月 | f2383da1b26f414abcac7b9ce6eada4d |
| 澳门人家 | 年代岁月 | 18f06a2a1f7b4a9f89618388edc8a2c9 |
| 大秦赋 | 古装剧情 | 2a2eeb9104ab4e5589375987e5956aa4 |
| 美丽中国自然 | 纪录片（新建） | 24f5603d81404ef0a874392e46f94b2b |
| 记住乡愁·门楣之上 | 纪录片 | 8723803571fd48a69e15c796eae8f4ee |
| 文脉春秋·历史文化名城篇 | 纪录片 | cf703a148e794f7fb714e1c6f8d82a18 |
| 中国微名片·世界遗产S3 | 纪录片 | ac3e1f58ad454d75ba5e2d6e42979d9f |
| 国家记忆 | 纪录片 | d71aea58b9b5438284fa57a8b5852cd1 |
| 考古公开课 | 纪录片 | 214a3e059b974dc2bd2761339e0ad8b2 |
| 军武零距离 | 纪录片 | 22df3a1ab28a454590b12fdd4f81f891 |
| 2026航天之夜 | 综艺 | 75d608b00648462381c7139deb739e0e |

**性质**：每个条目是**单集节目**（4K 专区的详情页就是一集），不是整剧轮播，播完即结束。
URL 为固定 guid、无签名，可直接写死在 CH（已确认长期有效）。

**实机**：绝境铸剑 41/46s、国家记忆 37/41s、大秦赋 38/41s，均 1920×1080、0 黑屏 0 错误。

**新建「纪录片」分类**（7 条），避免把纪实节目混进电视剧类目。

---

## 0.23 2026-12-27 重要澄清：轮播台并非全部降清晰度（源分两类）

用户实测反驳成立：**奔腾年代一直 1920×1080、81/85s 零异常**，没有降清晰度。
此前把「38 个 CNTV 源台」说成「轮播台都被压到 360p」是**以偏概全**，在此更正。

轮播台（166 个 tvId）的真实源构成（按 `get_current_carousel` 返回的 host 分类）：

| 源 | 台数 | 实测分辨率 | 结论 |
|---|---|---|---|
| 第三方 `hw-v.cztv.com`（中国蓝）等 | 26 | **1920×1080 h264**（个别 hevc） | **原生高清，不受影响，不要动** |
| CNTV `newcntv.qcloudcdn.com` / `hls.cntv.lxdns.com` | 38 | 850 改写后 640×360 | 只有这批需要降级处理 |
| 当期无源（接口限流或未排播） | 102 | — | 不在改动范围 |

第三方源示例：奔跑吧-合集 / 奔跑吧兄弟-合集 / 跑男来了 / 王牌对王牌 / 天赐的声音 → 均 1920×1080；
潜伏（vip.lzcdn2.com）→ 1080x606。
奔腾年代走 `/car?tvId=600596`，云图返回 `v7.longshengtea.com/.../index.m3u8`，第三方 1080p。

**排查纪律**：判断某个轮播台清晰度，先看 `/car?tvId=` 实际 302 到哪个 host，
**不要默认所有轮播台都是 CNTV 源**。只有 host 属于 CNTV 系时，§0.21/§0.22 的限制与降级才适用。
注意第三方源里有 **hevc 1080p**（如奔跑吧-特别篇-合集），Chromium 直解可能不行，需另评估。

---

## 0.22 2026-12-27 找到 CNTV 1080p 未加密源（4K 专区 4000 档）

**发现**：CNTV「4K 专区」用另一套档位 `asp/hls/4000/`，**未加密的 1920×1080 H.264 + AAC**，约 **2.88 Mbps**，
不限时。比原来的 720p(h5e) 还高，码率却更低。

档位实测（同一 guid，ffmpeg 复核）：

| 档位 | 结果 |
|---|---|
| `asp/hls/300/600/1000/1500/2500/3000/4000` | 普通剧全 **404** |
| `asp/hls/450` | 480×270（master 只暴露这一个） |
| `asp/hls/850` | **640×360**（未加密上限） |
| `asp/hls/1200` `asp/hls/2000` | 200 但内容是 450 的 480×270（CDN 回退） |
| **`asp/hls/4000`（4K 专区 guid）** | **1920×1080 h264 + aac 48k，273 片，2.88 Mbps** |

**关键约束**：4K 版是**按剧独立发布**，guid 与普通版不是一套。例：
《富春山居》普通版 `62b825f6…`（最高 360p）／4K 版 `19cd6a9d9c1e4656b7022b74bfdf7af7`（1080p）。

批量拿映射的三条路都不通，别重复试：
- `tv.cctv.com/4K/index.shtml` 只有 17 个链接、5 部剧名（静态推荐位），`index_1~4.shtml` 全 404
- `4k.cctv.com` 域名不存在，`tv.cctv.com/lm/4kzt/` 404
- `search.cctv.com/search.php` SSR 页面 0 个视频 id，`ajaxSearch.php` 直接 **403**

所以只能维护一张「剧名 → 4K guid」表。

**实现**：`main.js` 新增 `CNTV_4K` 映射 + `carPick4k(title)`，`_carResolve` 里优先试 4K，
探测失败自动回落 `carPickBest`（850 → 450）。表里当前只有：

```js
const CNTV_4K = { '富春山居': '19cd6a9d9c1e4656b7022b74bfdf7af7' };
```

**补表方法**：搜 `<剧名> 央视网 4K专区`，拿到 `tv.cctv.com/YYYY/MM/DD/VIDExxx.shtml`，
抓该页正则 `["']([0-9a-f]{32})["']` 取 guid，再确认
`asp/hls/4000/<guid>/4000.m3u8` 返回 200 且 ffmpeg 报 1920x1080，才加进表。
（4K 版的时长/分片与普通版一致，所以 `offsetTs` 的 cut 仍然对齐。）

**实机**：富春山居 **1920×1080，98/100s，0 卡顿/黑屏/错误，缓冲 54s**，CH 标 `1080p`。

**覆盖现状**：166 部轮播剧里目前确认 1 部有 4K 版；其余仍走 850（640×360）/450（480×270）。

---

## 0.21 2026-12-27 轮播台播不出（CNTV 720p DRM 被上游限时，改走未加密线）

**现象**：VOD 轮播台（如《富春山居》）点开能起播，约 40~50 秒后卡死，播放器提示「网络开小差了」。

**定位过程（关键是否掉两个假设）**

| 实验 | 结果 | 说明 |
|---|---|---|
| 富春山居，现有裁剪逻辑 | ct 到 49.9s → `err=3` | 复现 |
| 富春山居，**完全不裁剪**（从 0.ts 播） | ct 到 49.8s → 同样 `err=3` | **排除裁剪逻辑** |
| 青春之城（同链路对照台） | ct 到 39.8s → 同样 `err=3` | 不是单个台的问题 |
| 分片 0~11.ts 逐个取 | 全部 200、2.3~2.8MB | **排除分片损坏** |
| 四个码率子列表结构 | 均 273 片 / 2724.3s / seq=0 | **排除码率间错位** |
| 未加密 850 线（hls.js 直播） | **151 秒 0 卡顿 0 错误** | 可行替代 |

结论：CNTV `h5e` 720p（DRM）线对非官方来源只放行约 1 分钟，到点必 `MEDIA_ERR_DECODE`。
与裁剪、分片、码率都无关，`/cntv` 这条 webview 方案整体失效。

**修复**

1. `main.js` 新增 `carPickBest()`：`_carResolve` 拿到 450 直链后，先把 `/asp/hls/450/`、`450.m3u8`
   改写成 850 探一次（首个数据块含 `#EXTM3U` 且 200 才采用），否则回退原 450。
   - 850 = **640×360**，450 = 480×270，两者都未加密，可长时间播。
   - 探测必须按协议选 `http`/`https`：先前用 `http.get` 拉 https 地址会抛
     `ERR_INVALID_PROTOCOL` 被 catch 静默回退，表现为「改了却没生效」，已修正。
2. `tv_ui.html`：39 条轮播台源由 `/cntv?tvId=` 改为 `/car?tvId=`，清晰度标签 `720p` → `SD`。
3. `/cntv` 端点保留但标注【已停用】，仅供排查。

**实机回归（打包版）**

| 频道 | 结果 | 源码 |
|---|---|---|
| 富春山居 | 65/66s，0 卡顿/黑屏/错误，缓冲 54s | 640×360 |
| 青春之城 | 39/41s，0 卡顿/黑屏/错误 | 640×360 |

抓帧确认是《富春山居》正片（CCTV-1 台标 + 字幕），画面正常。

**覆盖率（39 条去重 38 个台，逐条实测）**：850 可用 **33** 个；剩 **5** 个 CDN 对 450/850 都返 403
（许你万家灯火、江河之上、我们的队伍向太阳、一路向前、依依向北风）——这些台在未加密线上当前拿不到源，
保留条目（`/car` 每次现解析，CDN 恢复即自动可用），但暂不可播。

**代价**：画质由 720p 降到 640×360（个别走到 480×270）。这是拿可用性换清晰度，720p 已无法连续播放。

---

## 0.20 2026-12-26 吉林挖掘（新增 5 台；修正东辽备源、通化升级 1080p）

### 新增：吉林省级地面 5 台
官网 `https://www.jlntv.cn/tv?id=104` 的 Nuxt 数据直接给出「看电视」频道及腾讯云签名流。
新增 **吉林都市 / 吉林生活 / 吉林影视 / 吉林乡村 / 吉林综艺文化**，全部实测 **1920×1080 H.264 + AAC**。

这些地址的 `txTime` 约为签发后 4 小时，去掉签名则 403，**不能写死到 CH**。
`main.js` 新增 `/jltv?id=<官网频道id>`：读取官网当前页面、按固定 channel hash 取当次签名，
缓存 10 分钟并合并并发请求，然后 302 到 `/proxy`。官网 id：都市 1532 / 生活 1534 / 影视 1535 / 乡村 1536 / 综艺文化 1538。
五台经本地 `/jltv` 复验均为分片 200；真实 Electron 播放器回归：
都市长测 150/151s，其余四台各 29/30s，**全部 0 卡顿、0 黑屏、0 hls 错误**。
五台均已抓帧核对台标：都市 / 生活 / 影视 / 乡村 / 综艺·文化，与频道名一致。

### 其他落地修正
- **东辽综合**：找到独立 `stream5.jlntv.cn/dl/` 流，去掉原先误挂的东丰 `/df/` 备源；实测 720×576 有音视频，抓帧明确显示「东辽综合频道」。
- **通化新闻**：新增 `live-master.jlntv.cn/thhd/sd/live.m3u8` 主源，实测 1080p，实机 27/30s、0 卡顿、0 黑屏。

CH **1226 → 1231**。吉林卫视、延边卫视不动。
已重新打包；打包版回归吉林综艺文化 34/35s、东辽综合 19/20s，均 0 卡顿、0 黑屏、0 错误。

### 找到但未入库 / 无公网源的候选
- **乾安综合**：`stream6.jlntv.cn/qa/playlist.m3u8` 分片 200、ffmpeg 也有 320×240 视频轨，但实机 30s 持续全黑，已撤销新增。
  这说明「有视频轨」仍不等于「有可看画面」，最终必须过实机抓帧。
- **吉林市科教 189293**：云图只有 91kds `c7.m3u8?id=jljltv3`，live1 非 HLS、live2 404；`jilin2/jilin3` 猜测路径也全 404。
  吉林市官方仍有科教、生活两个频道，但本轮未从雾凇融媒公网页拿到直播流。
- 旧 `stream1.jlntv.cn`（吉林都市/生活/影视/乡村/公共新闻/7频道/东北戏曲）已 **NXDOMAIN**，由上述官网签名流替代。
- GitHub 搜索：`kingslyliu/JLIPTV` 与 `Wyf841015/JLLTIPTV` 主要是旧运营商 RTSP/组播；imDazui 的吉林电信列表 56 条全是 `rtp://239.37.x`。
  长春娱乐/商业/新知、榆树综艺、安图综合/民声等公网候选实测为超时、NXDOMAIN、403 或 404，均未入库。
- 蛟河、延吉、安图等仍能确认有自有 App，但公开搜索只证明「App 内可看」，不等于存在公网直链；本轮没有因此添加条目。

临时脚本、列表缓存、候选 JSON 和抓帧均放系统临时目录 `Temp/networktv-jl`，收尾时整目录清理；仓库不留本轮一次性文件。

---

## 0.19 2026-12-26 辽宁挖掘（聚焦市/区县；新增 0；移除冻结的锦州公共）

> **补充更正**：本轮一开始误把精力放在「辽宁卫视」上（把咪咕源提到首位），这是错的——
> 卫视频道本就有央视频稳定源，系统会自动 `→ yangshipin webview`。已**完全回退**辽宁卫视源顺序，原样保留。
> 真正该挖的是市/区县，以下全部为市/区县方向的排查。

### 云图辽宁 22 台（含市台与区县台）全灭
清单接口有数据（14851 字节），但 **`_mine_prov.js` 内置 healDec 解不开**（`all.length` 抛 TypeError）。
本轮曾用临时脚本调用 `_df_list.js` 更健壮的 heal 拉取并缓存辽宁清单；排查结束后脚本与缓存均已清理。
辽宁清单 22 条：省级 5 + 大连 4 + 沈阳/**鞍山/盘锦/辽阳/锦州/营口/抚顺/葫芦岛/本溪/铁岭/朝阳** 各 1 + **龙港(110524)/连山(110525) 两个区县台**。

判定 22/22 失败，**同族对照**（方法论第 8 条）后才定位：

| 91kds 家族 | 实测 | 影响 |
|---|---|---|
| `hetv`（河北） | ✅ 分片 200 | 在库河北台正常 |
| `iqilu`（山东） | ❌ 404 | **在库胶州/即墨/黄岛/崂山区县台受影响** |
| `bfgd`（辽宁，c7） | ❌ 302 → `121.40.201.125` 404 | 辽宁省级 + 全部市台 |
| `lnsytv`（沈阳，b7） | ❌ 200 但内容 `playUrl error!` | 沈阳新闻；换了 lnsytv1/lnsytv2 与 4 种 Referer 全部同样 |

→ **91kds 是按 f 家族分别存活的**，辽宁的 bfgd/lnsytv 两个家族都已停。

### 发现但用不了的通道
| 通道 | 结论 |
|---|---|
| **北方广电直连** `httplive.slave.bfgd.com.cn:14311/playurl?programid=4200000xxx` | 沈阳新闻源里挖到的辽宁有线原生地址，`programid` 就是 kds 里的 `id`（龙港 4200000490 / 连山 4200000491 / 鞍山 4200000274）。但 IP `39.152.204.1` 是**移动网内**，本机全 timeout |
| **辽宁广电** `www.lntv.cn` | DNS 通（218.25.96.8），http/https 均 TCP 超时 |
| **14 市政府门户** | 全部 HTTP 200 可达，**0 条 m3u8/flv**；「直播」字样全是文旅广电局的机构介绍页 |
| **大连天健网** `dltv.cn` | 可达（37KB），63 个链接里 0 个直播相关 |
| **大连融媒平台** `dlrm.cn` | **真实存在**：JS 走 `nginx-dlrm.dlrm.cn`，外网 API 是 `wan-dlrm.dlrm.cn`。但主站 WAF 403；`wan-dlrm` 任何路径都返 **500**（页面引入 `sm2.js`+`doEncrypt.js`，接口走国密 SM2 加密）；媒体平台 `wan-mediax.devx.fzyun.io` 解析到 `172.19.83.130` 属**内网** |
| **北斗融媒 App**（`com.beidou.yun` 4.0.82，187MB，**未加固**） | 核心域 `lnbdy/bdrm/zbhk.lnyun.com.cn`（zb=直播回看 CDN，可访问）、`server.lncloud.net/cloud/apis/`（Spring Boot 活着）。但**直播接口路径不在静态字符串里**（`cloud/apis/*` 只有 AI 聊天/上传），宽松搜 700 条含 live 常量全是 ExoPlayer 的，本轮未逆出 |
| **`<拼音>rm.cn` 枚举** | `syrm.cn/fxrm.cn/tlrm.cn/cyrm.cn` 全指向同一台 `47.243.49.254`（抢注停放）；`dlrm.com.cn` 德国机房；`syrm.com.cn/cyrm.com.cn` 是 Cloudflare —— **除 dlrm.cn 外全是噪声** |

### GitHub 上的辽宁源（2026-12-26 补查，结论：也没有公网可播的市/区县台）

网络限制：`raw.githubusercontent.com` / `cdn.jsdelivr.net` / `raw.gitmirror.com` 全部 ECONNRESET，
但 **`api.github.com` 200 可用**、**`ghproxy.net` 200 可用**。所以两个通道并用：
`.m3u` 内容走 `ghproxy.net` 前缀拉，单文件走 GitHub Contents API 的 base64。

**扫过的仓库和结果**

| 仓库 | 与辽宁相关 | 实测结论 |
|---|---|---|
| `imDazui/Tvlist-awesome-m3u-m3u8`（10 个列表全下） | 212 条 | 见下表，全部不可用 |
| `pro0x400gg/IPTV`（★24，辽宁 IPTV 整理，昨天还在更新） | 148 条**全是 `rtp://232.0.0.x` 组播** | 组播，公网必死 |
| `l64142139/iptv-liaoning` | `辽宁广电.m3u` 101 条**全是 `120.76.248.139/live/bfgd/…`**；`辽宁联通.txt` 全是 `116.2.175.158:4010/rtp/…`（udpxy 转单播，LAN 内） | 见下「bfgd 中继」；udpxy 端口 **ECONNREFUSED** |
| `Long1982A/lntv`（辽宁移动内网直播源） | 5 个 txt 共 500+ 条 | `10.255.128.136`（内网）、`hwottcdn1.ln.chinamobile.com`→`39.135.126.62` **TCP timeout** |
| `xiaotian89/ln-mobile-iptv` | 只是把辽宁移动 IPTV 容器化的脚本，无源列表 | — |
| `whoiscareful/iptv` / `a85828645/IPTV` | 组播 / 空文件 | — |
| `iptv-org` `Kimentanm` `zbefine` `fanmingming` `BurningC4` `vbskycn` | 23 条，**除 42.176/丹东外全是卫视** | 见下表 |

**imDazui 里所有非卫视候选逐条实测（`_judge.js --video`）**

| 候选 | 结果 |
|---|---|
| 42.176.185.28:9901 `tsfile/live/1005..1012_1.m3u8`（辽宁北方/生活/体育/教育青少/经济/公共/影视剧 7 套） | **TCP 9901 timeout**（河南电信 IP，本网络不通） |
| 59.47.133.234:64230 / 64231（**丹东新闻综合 / 丹东公共频道**，唯一的市级台） | **TCP timeout**（辽宁电信 IP） |
| `lms.csytv.com/Live/122|123|124`（沈阳新闻/辽宁经济/辽宁公共） | **域名 NXDOMAIN**（223.5.5.5 复核同样无记录） |
| `pili-live-hls.livewafangd.sobeycache.com`（**瓦房店新闻综合/经济生活**） | **域名 NXDOMAIN** |
| `live2.asbctv.com`（鞍山图文/鞍山公共） | **域名 NXDOMAIN** |
| `httpdvb.slave.ttcatv.tv:13164`（辽宁广电直播源.m3u 全部 142 条） | **域名 ENODATA**（无 A 记录） |
| `120.76.248.139/live/bfgd/<programid>.m3u8`（bfgd 公网中继，GitHub 上多个仓库共用） | **只中继 index，不中继分片**：index 200 且能吐出**新鲜 accesstoken**，但分片 URL 仍指向 `httplive.slave.bfgd.com.cn`→`39.152.204.1`，**timeout**。试过 `/live/bfgd/<id>/<seg>.ts`、`/live/bfgd/<id>.ts`、`/hls/bfgd/…` 全 404 |
| `ivi.bupt.edu.cn/hls/lntv.m3u8`（北邮校园中继，卫视） | 解析到 `58.200.131.x`，**TCP 80 timeout** |
| `hwottcdn.ln.chinamobile.com` `39.134.61.219` `111.40.205.87` `112.50.243.8` `39.134.52.153` `59.46.18.134:8114` | 全 **TCP timeout** |

**排查记录**：`120.76.248.139` 只能刷新 bfgd 的 accesstoken，分片仍不可达，不能作为可播源。
programid 映射仅保留作接口排查索引：辽宁经济 4200000480 / 公共 4200000481 / 影视剧 4200000070 / 北方 4200000071 /
都市 4200000610 / 教育青少 4200000075 / 沈阳 4200000059 / 鞍山 4200000274 / 盘锦 4200000283 / 辽阳 4200000280 /
锦州 4200000277 / 营口 4200000278 / 抚顺 4200000275 / 葫芦岛 4200000284 / 本溪 4200000312 / 铁岭 4200000281 /
朝阳 4200000282 / 龙港 4200000490 / 连山 4200000491。

### 在库频道处理
| 频道 | 处理 | 依据 |
|---|---|---|
| 锦州公共频道 | **移除** | 分片路径停在 `…/jinzhou5/20260113/ts/…`，兄弟频道 jinzhou1/2 都是当天 `20261226` → 已冻结 |
| 锦州新闻综合 / 锦州教育 | 不动 | 实测 `h264 1920x1080`，正常 |
| 辽宁卫视 | **完全回退到原样** | 卫视有央视频稳定源，不该动 |

CH 1227 → **1226**（辽宁分类仅剩锦州 2 台）。

### 结论：辽宁市/区县台在公网拿不到，根因是「辽宁有线统一承载」
辽宁的省市县台几乎全部由**北方广电（bfgd）** 承载，走 `httplive.slave.bfgd.com.cn` + 移动网内 IP，
公网无第二出口；大连虽有独立的 `dlrm.cn` 平台，但接口是 SM2 加密。
**与天津的机制不同**：天津是「IP + mTLS 双锁」，辽宁是「移动网内 IPTV 单出口」。
GitHub 上的辽宁源也没有绕开这一点——里面除了卫视，**只有组播（`rtp://232.0.0.x`）、私人内网（`10.255.x`）、
别人的 udpxy（已关）和 bfgd 公网中继（只中继 index 不中继分片）**，已逐条实测（见上一节表格），未新增任何频道。

后续只继续公网官方渠道：① 逆 `sm2.js` + `doEncrypt.js` 打通 `wan-dlrm.dlrm.cn`（只覆盖大连）；
② 真反编译北斗融媒 dex 找动态拼装的直播接口（覆盖全省，成本最高）。
**不把特定运营商网络或更换用户网络作为使用前提；当前环境实测不可播的源不入库。**

### ⚠️ `_judge.js --video` 判定曾有两处 bug（已修，影响历史结论可信度）
1. **探测对象错了**：原来对「分片 URL」探测，HLS 音视频分离时单分片只有一轨 → 误判 AUDIO-ONLY。改为对 **media playlist（final）** 探测。
2. **`-tls_verify 0` 参数本项目 ffmpeg 不支持**（`Option tls_verify not found`），整个探测直接失败、stderr 无 Stream 行 → 被当成"无视频"。已移除该参数。
3. 新增保险：**只有 `Input #0` 识别成功 + 有音频 + 无视频才判 AUDIO-ONLY**；ffmpeg 自身失败时 `v=null`，不再误判。

修正后复核：辽宁卫视 OK、锦州公共 OK（但冻结）、津南二套 AUDIO-ONLY（正确）。
**注意**：§0.18 之前用旧判定的结论若涉及 AUDIO-ONLY，建议用新工具复跑一次。

### 实机验证受阻（环境，非源问题）
`_cdp_play.js` 下三个台（辽宁卫视/天津卫视/锦州新闻综合）全部起播失败，但同一时刻 ffmpeg 对锦州直连源能正常识别 h264 1080p。
日志实锤：分片下载 15~40 秒/片（分片本身只有 9.8 秒），`链路喂不满该源码率`，频繁 `buf=0.1s`。
→ 是**当前网络带宽不足**，不是源失效。本次结论以 ffmpeg 轨道实测为准。

---

## 0.11 2026-12-24 窗口隐藏时黑屏误判（§0.9 待修项已收口）

**现象**：窗口最小化/被其它窗口完全遮挡时，Chromium 停止为隐藏窗口出帧，`totalVideoFrames` 不再增长，
页面判「3.5s 无新解码帧 → 源黑屏」并重建链路（`[black] ... → 整条链路重建`），最小化久了会一路退到阶梯换源。

**根因**：黑屏判定只看了 `document.visibilityState==='visible'`，而该值在渲染进程里并不可靠
（窗口被遮挡、webview 场景下仍会报 visible），没有任何"窗口真的在屏幕上"的权威输入。

**修复（两层）**
1. `main.js`：`createWindow()` 里给窗口挂 `show/hide/minimize/restore` 监听，把
   `win.isVisible() && !win.isMinimized()` 的**权威可见性**通过 IPC `win-visible` 广播给页面，
   变化时才发（日志 `[app] 窗口可见性 -> visible|hidden`），`did-finish-load` 后补发一次当前值。
2. `tv_ui.html`：黑屏判定条件从「`document.visibilityState==='visible'`」改为
   「`S.winVisible!==false` **且** `document.visibilityState==='visible'` **且** rAF 心跳在 2s 内」。
   rAF 心跳（`S._rafAt`）补上了"窗口可见但被完全遮挡"这一层——遮挡时主窗口 rAF 也会停，同样不该判黑屏。

**实测（dev 实例 + CDP，济南平阴 46s）**
- 起播 7s、播放 39/46s、卡顿 0、黑屏 0、错误 0；
- 第 18s 用 `ShowWindowAsync(SW_MINIMIZE)` 最小化 22s：日志只有
  `[app] 窗口可见性 -> hidden` / `-> visible`，**期间 0 条 `[black]`、0 条 `[stall]`**；
- 恢复后继续正常推进（ct 1s/s），未触发任何重建。

**同批收尾**：根目录 119 个历史 `.bak/.ok_*/.clean/...` 快照归档到 `_archive/20261224/`（已加 `.gitignore`），
一次性抓取产物（`_cn.m3u`/`_sdtv.html`/`_yt_9059x.txt` 等）清除。

**打包版回归（2026-12-24 19:15 产物）**
- 最小化 20s 再恢复：日志只有 `hidden`/`visible`，`[black]` 0 条、`[stall]` 0 条，画面继续推进（`ct` 未回退、未重建）。
- 前台干净回归：河南延津综合 30s，起播 2s、播放 29/30s、卡顿 0、黑屏 0、缓冲 35s、错误 0。
- 注：`tools/_cdp_play.js` 自己的「黑屏」计数按 `totalVideoFrames` 不涨判，最小化期间 Chromium 停帧仍会被它记 1 次；
  这是取证脚本的口径，不是应用行为（应用日志无 `[black]`）。要当验收结论时别在采样窗口里最小化。

---

## 0.12 2026-12-24 北京区县融媒体挖掘（结论：公网无可播 24h 频道，未新增）

**云图口径**：`get_df_channel_by_province?province=北京` 给 29 条，其中区县台 7 个；
`get_channel_id_by_name` 精确名补到 9 个（多出 **昌平电视台 189002**、**怀柔电视台 189675**；延庆不在云图，CH 里那条来自直链）。
全省遍历脚本 `tools/_bj_scan.js`（province / ids / judge 三种模式），按名脚本 `tools/_bj_ids.js`。

**9 个区县台逐条实测（`_judge.js` 口径，分片最终 200 才算可播）**

| 台 | tvId | 源 | 实测 |
|---|---|---|---|
| 大兴新闻综合 | 90254 | `v.91kds.com/b7/polyv.m3u8?id=bjdxtv1` | KDS 专线回 `playUrl error!`（后端未配） |
| 平谷电视台 | 189788 | `v.91kds.com/b7/bjpgtv.m3u8?id=bjpgtv1` | 同上 `playUrl error!` |
| 门头沟电视台 | 110039 | `v.91kds.com/b7/bjmtg.m3u8?id=bjmtg1` | 同上 `playUrl error!` |
| 怀柔电视台 | 189675 | KDS `tianma.m3u8?id=9` / `pili-live-hdl.huairtv.com/bjhr/hrxw.m3u8` | KDS error；pili TLS `internal error`、http 502 |
| 昌平电视台 | 189002 | 云图 `data` 为空（`hasEncryption:true`） | 平台侧无源配置 |
| 房山电视台 | 189001 | `live.funhillrm.com/2/sd/live.m3u8`（3 条） | 域名无 DNS（公网 DNS 同样无记录） |
| 石景山 | 109293 | `live.sjsrm.com/bjsjs/sd/live.m3u8`（2 条） | http 超时；https 证书已过期 |
| 通州电视台 | 110037 | `pull.dayuntongzhou.com/live/tztv.m3u8` / rtmp | 403（华为云 CDN，`Server: Server`）；根路径 500 |
| 顺义电视台 | 110038 | `livepgc.chinamcache.com/pgc/…flv?auth_key=` | ~~auth_key 过期~~ **更正（12-24 复测）：签名仍有效（200 + `video/x-flv`），是房间没在推流，详见 §0.13** |

**同族对照（证明不是本网络的问题）**：`v.91kds.com` 的 KDS 改写对**北京新闻 90315 返回 302 可播**（`brtv-play.v.btime.com`），
所以区县那 4 个 `playUrl error!` 是后端没接，不是签名/网络；延庆在库源 `videoplaynew.yanqingrmzx.com/yq/ds.m3u8` 实测 200（分片 200）。

**还查过的方向（都无 24h 电视流）**
- 16 个区政府门户（`tools/_bj_gov.js`）：只有「视频新闻/政务视频」点播，无电视直播入口。
- 融媒域名枚举（`_bj_rm_domains.js`，`<拼音>rmzx.com / rm.com / rtv.com / tv.com.cn` ×16）：只有 `yanqingrmzx.com` 解析。
- 房山融媒网 `www.funhillrm.cn` 活着：`/api/open/fs/live_list.php` 10 条**全是活动直播**（`live_type=local`、`has_live_video=0`），
  `tv_list.php / channel_list.php / live_tv.php` 全 404；`live.funhillrm.com`（.com）才是当年挂 24h 流的老域名，已无解析。
- 北京时间 `www.btime.com/live`：SSR 页面里 0 个 m3u8、0 个 `btv-play`，只有活动直播与直播预告，无区县常设频道。
- 大运通州网 `dayuntongzhou.com`、石景山融媒 `www.sjsrm.com`、`chinamcache.com`：域名无解析或站点无响应。

**结论**：北京区县台（东城/西城/朝阳/海淀/丰台/石景山/通州/昌平/大兴/顺义/房山/门头沟/平谷/怀柔/密云）公网没有可播的 24h 频道，
云图收录的 9 个全部死源，**未向 CH 添加任何条目**（按"不写播不出的台"规则）。延庆电视台（已在库）是唯一可播的北京区县台。
顺带：北京其余非区县台里 `中国气象 hls.weathertv.cn`、`京视剧场 39.134.24.x`、`置业频道 111.20.35.103`、`书画频道 125.210.152.18`、
`早期教育 60.255.49.202` 本网络全部 TLS/连接超时（形态与 `stream3.hndt.com` 的链路拦截一致），**需异网复核后才可判死**，本次不动。

---

## 0.13 2026-12-24 顺义 auth_key 复查：签名没过期，是房间停推

**起因**：§0.12 把顺义记成「auth_key 过期」，复查后该判断不成立。

**实测（`tools/_bj_sy_auth.js` / `_bj_sy_bytes.js` / ffmpeg）**
- 无签名直连（flv / m3u8、http / https、带 Referer、移动 UA）→ 一律 403，鉴权是强制的，绕不过。
- **带旧签名 `auth_key=1697077107-0-0-dff3093c…` 的 FLV → 200**，响应头 `content-type: video/x-flv`、
  `x-tengine-type: live`、`access-control-allow-origin: *`。即**2023-10 的签名今天照样被接受，没做时间戳过期校验**。
- 但 30s 收到 **0 字节**；ffmpeg 复现：`Stream ends prematurely at 0` / `Error in the pull function` / `End of file`。
  → 服务器认签名、开了连接，**推流端没有数据**。
- 同签名换 `.m3u8` → 403：签名绑定 URI，flv 的签名不能给 m3u8 用（所以没法用 m3u8 交叉验证，但 flv 证据已足够）。

**结论**：顺义播不了**不是签名问题**，auth_key 无需也无法"恢复"（私钥在平台方，自己造不出来；但旧的还能用）。
真正原因是这个 PGC 房间已停止推流。旁证：顺义新闻网 `www.bjsytv.cn`（区融媒体中心官网）的
「顺义电视台」`/station/index` 页只挂最新一期《顺义新闻》的**点播**（`playerJson/newvod`），全站没有 24h 直播页；
`playerJson/live|newlive|tv|vod/<PGC房间hash>.js` 全 404，PGC hash 与该平台的媒体 id 不是一套。

**若日后要恢复**：① 顺义重新推流 → 旧 FLV 地址直接可用（签名长期有效）；② 换了房间/平台 → 只能从顺义融媒 App 拿新地址。
当前不入库。

---

## 0.14 2026-12-24 北京 16 区融媒体「官网/App」逐区排查（补 §0.12 的盲区）

§0.12 只系统抓了 16 个**区政府门户**（都只有点播），**区融媒体中心自己的官网/App**当时只查了房山、顺义。
本轮把 16 区全部补齐。方法：先按已知命名规律枚举域名（`tools/_bj_rm_sites.js`，`bj<缩写>tv.cn` / `<拼音>rm.cn` / `rmzx.cn` / `rtv.cn` 等 13 区 ×11 个候选），
再逐区搜索官方客户端与直播渠道。

**域名枚举全是坑**：`cyrm.cn`=崇阳融媒、`hdrm.cn`=海东融媒、`tzrm.cn`=滕州融媒（外地同名缩写）；
`dctv.cn`/`dxtv.cn`=停放页、`mytv.cn`=垃圾站、`hrtv.cn`=nginx 默认页。北京这些区**没有按规律命名的独立官网**，枚举法无效。

**16 区官方渠道与公网直播流结论**

| 区 | 官方渠道（实测/检索确认） | 公网 24h 直播流 |
|---|---|---|
| 延庆 | `videoplaynew.yanqingrmzx.com/yq/ds.m3u8` | ✅ **已在库，分片 200** |
| 顺义 | `bjsytv.cn`（仅点播）+ App | ❌ 签名有效但房间停推（§0.13） |
| 房山 | `funhillrm.cn`（live_list 10 条全活动直播） | ❌ 无 24h 接口 |
| 大兴 | 「北京大兴」App + 「这里是大兴」视频号（每天 19:35 新闻） | ❌ 无网页流 |
| 昌平 | 「北京昌平」App（**2023-08 起有 24h 电视直播频道**） | ❌ 仅 App 内 |
| 平谷 | 「平谷融媒」App（**touchtv/触电传媒**，含手机电视）+ 歌华 66 频道 | ❌ `touchtv.cn` 已不解析 |
| 怀柔 | 「北京怀柔」App（**天脉 tenma**，`com.tenma.ventures.bjhrhhhxvl`，含 24h 电视直播）+ `www.huairtv.com` | ❌ 仅 App 内 |
| 密云 | 客户端（密云电视台/电台在线直播点播）+ 歌华有线 | ❌ 仅 App 内 |
| 通州 | 「融汇副中心」App（DCloud 套壳 `io.dcloud.H5A353B0E`） | ❌ `pull.dayuntongzhou.com` 403，官网域名废 |
| 朝阳 | 「北京朝阳」App（现场直播/精彩回顾点播） | ❌ |
| 海淀 | 「掌上海淀」App + 海淀网 + **海淀有线数字电视** | ❌ 有线电视，非公网流 |
| 丰台 | 「北京丰台」App（H5/活动直播） | ❌ |
| 石景山 | 「北京石景山」App + 歌华 804 频道 | ❌ `live.sjsrm.com` 死 |
| 门头沟 | 「北京门头沟」App | ❌ |
| 东城 | 「北京东城」App + 歌华「美丽东城」专区 | ❌ |
| 西城 | 同东城（客户端 + 歌华专区） | ❌ |

**怀柔补测**：`www.huairtv.com` 是个 Truck 平台 SaaS 建站 SPA（首页永远「加载中」），
`IndependentlyDeploy.js` / `websiteJsonKeyList.js` 只是壳，直播能力在「北京怀柔」App（天脉）里，与该宣传站不是一套。

**结论不变**：16 区里只有延庆有公网可播的 24h 频道，未新增。
**若还要继续，只剩逆 App 一条路**，优先级（均有明确 24h 电视直播）：
① 怀柔-天脉（云图源名就叫 `tianma.m3u8?ip=bjhrtv&id=9`，天脉平台通常一套接口覆盖多区，逆一个 APK 可能带出多区）；
② 平谷-touchtv；③ 昌平-「北京昌平」App；④ 密云、通州（DCloud 套壳易抓包）。

---

## 0.15 2026-12-24 怀柔 App 逆向下钻：天脉平台已停服（附 APK 获取方法）

**APK 怎么拿到的（可复用）**：应用宝老接口仍然服务端渲染、直接给直链，新页面（sj.qq.com/appdetail）只是 JS 壳抓不到：

```bash
# 详情页 HTML 里能正则出 imtt.dd.qq.com 的 apk 直链
curl -s "https://a.app.qq.com/o/simple.jsp?pkgname=com.tenma.ventures.bjhrhhhxvl" | grep -o 'https\?://[^"'"'"']*\.apk[^"'"'"']*'
# → http://imtt.dd.qq.com/sjy.00022/sjy.00004/16891/apk/93422B4E….apk?fsname=com.tenma.ventures.bjhrhhhxvl_2.0.8.apk
```
（apkpure / apkcombo 在本网络全部 TLS 超时或 NXDOMAIN；小米商店 4.4KB 空壳；豌豆荚、应用汇、当乐均 404。**应用宝是唯一可用渠道**。）

**逆向结果（怀柔 2.0.8，137MB）**
- 结构：天脉（Tenma Ventures）cordova 套壳 + **360加固**（`assets/libjiagu_a64.so`、`classes.dex` 28MB）。
  dex 字符串被加密，全量搜 URL 只出 50 条 SDK 域名（Mob/华为推送/ShareSDK），业务接口一条都搜不到 → **静态搜字符串无效，必须先脱壳**。
- 但 **assets 里的明文配置直接给出了后端**：

```
assets/prod_conf.properties   → api.url=http://mp.burst.higgses.com/   api.isRestful=false
assets/dev_conf.properties    → 同上
assets/pages/login01/plugins/tm-plugin-login/www/TMLogin.js → cordova 插件 "tm-plugin-login.TMLogin"
```

- **`mp.burst.higgses.com` 现在无 DNS 记录（ENOTFOUND）**，`higgses.com` 是天脉的旧 API 域名。
  → **天脉平台已经停服**，这也是云图给怀柔的 `tianma.m3u8?ip=bjhrtv&id=9` 在 91kds 专线上一直回
  `playUrl error!` 的真正原因：不是 KDS 没配，是上游天脉没了。
- `tenma.cn` 全子域泛解析到同一个 170.33.12.185 落地页，`www.huairtv.com` 是 Truck 平台 SaaS 宣传站，都与直播无关。

**顺带说明「市区的区」**（东城/西城/朝阳/海淀/丰台/石景山）为什么没有可测的源：
云图北京 29 条里**根本没有这 6 个区的条目**，按名精确查（`北京东城`/`东城电视台`/`东城融媒` 等 20+ 变体）全部 null；
它们不是"没查"，而是**北京城区本来就没有独立的公网电视频道**——节目走歌华有线区县专区
（东城「美丽东城」专区、石景山 804、平谷 66、密云/通州融媒在联通移动 IPTV 组播），官方 App 内才有直播入口。
所以对这 6 个区，除非逆到各自的 App 后端（而且后端还活着），否则不存在可测地址。

**结论**：怀柔这条线到 App 后端就断了（平台停服）。若后续要再试，顺序应为：
① 平谷（touchtv/触电，平台还在运营，`touchtv.cn` 虽不解析但 App 后端可能是别的域）；
② 昌平「北京昌平」；③ 通州「融汇副中心」（DCloud 套壳，包名 `io.dcloud.H5A353B0E`，最容易抓）——都需先按上法拿 APK。

---

## 0.16 2026-12-24 天津频道挖掘（云图无天津；市级台 IPTV 地域锁；新增 0 条）

### 云图完全没有天津（重要，以后别再白试）
`/channel/get_all_province` 返回 30 个省，**列表里没有天津**；
`/channel/get_df_channel_by_province?province=天津` 返回空（`code:0, data:"", success:true`）。
但 **`get_channel_id_by_name` 按名能查到 11 个天津市台**（省列表没有≠按名没有，这条经验对缺省省份通用）：

| 台 | tvId | 源 | 判定 |
|---|---|---|---|
| 天津卫视 | 57 | `fymb://8//天津卫视//0`、`ytulivea://YT0031` | 非 http 协议，不可直用（CH 里已有，走咪咕 `pid=608831231`） |
| 天津新闻 | 110482 | `live-bd.wisetv.com.cn/TJIPTV/TJXW.m3u8?secret=&timestamp=` | 403 |
| 天津文艺 | 112083 | `…/TJWY.m3u8` | 403 |
| 天津影视 | 112011 | `…/TJYS.m3u8` | 403 |
| 天津体育 | 112013 | `…/TJTY.m3u8` | 403 |
| 天津科教 | 112014 | `…/TJKJ.m3u8` | 403 |
| 天津都市 | 112012 | `…/TJDS.m3u8` | 403 |
| 天津购物 | 110481 | `…/TJSJ.m3u8` | 403 |
| 天津少儿 / 天津国际 / 天津公共 | 112015 / 110307 / 189018 | 云图无源 | — |

### 天津台的分发链路（逆津云 App 查出）
`wisetv.com.cn` = **万视达**（天津广电），市级台全部由它分发。逆「津云」（`cn.com.enorth.jinyun` 5.0.8，103MB，**网易易盾加固** `libnesec.so`，dex 仅 61KB 是壳）
后，从 `assets/data_chan.json` 明文配置里拿到：

```
"iptvTvRadioJson": "https://www.app2020.tjyun.com/jyappv300/public/iptv_today.json"   ← EPG，可用
"mntvLivePlayPage": "http://live-py.tvl.tjyun.com/p/livePlayer.html"                   ← 域名已死(ENOTFOUND)
"mntvLiveAppKey":   "7bec4d174989cbd2bc3c0f06a184393a1bb83a93aada20d4750c7e79f5a92bde"
"mntvLiveAppSecret":"31259b4218bbd083a56ef5c5527b102b"
```

- `iptv_today.json` 实测 200，**给出天津 8 套电视 + 12 套广播的频道 ID**（已存 `tools/_tj_iptv.json`、`tools/_tj_channels.json`）：
  卫视 698 / 新闻 699 / 文艺 700 / 影视 701 / 都市 702 / 体育 692 / 教育 693 / 三佳购物 697
  （前缀均为 `3000111000000000000000000000`，即 `…000698`），广播 682~691、1083、2746。
- `assets/*.skin` 内嵌客户端证书 **`CN=tianjin / OU=tjmntv`**（有效期 2017–2042）→ 万视达用的是 **mTLS 双向认证**。

### 403 定性：CDN ACL（地域），不是签名问题
用 mntv 的 AppKey/AppSecret 试了 11 种常见签名组合（md5/sha256、key+ts+secret 各顺序、path 参与、secret 原文、md5(secret)），
**全部 403 且响应体字节数完全一致** → 在签名校验之前就被拦。
`live2.wisetv.com.cn` 的自定义 403 页更直接写明 `PS-HUZ-01` 节点 `The access control configuration prevents…`。
→ 天津市级台 = **天津本地 IP + mTLS 客户端证书**双锁，公网（含本机）取不到。与山东/河南的运营商 IPTV 跨网不可达同源。

### 区县台
云图按名查 18 个区（和平/河东/河西/南开/红桥/滨海/塘沽/汉沽/大港/东丽/西青/津南/北辰/武清/宝坻/静海/宁河/蓟州）**全部 null**；
域名枚举（`<拼音>tv.top/com/cn`、`<拼音>rm/rmtz.top`）全是噪声：`binhaitv.cn` 是盗版影视站、`jizhoutv.com` 是光伏公司、
`beichentv.com` 是腾讯云未备案拦截页、`hexitv.com` 503。
**CH 里天津仅两条可播**：津南一套/二套（`play.jinnantv.top/live/JNTV1|2.m3u8?ztianjd`，区里自建，实测在库可用）。

### 结论
本次**新增 0 条**。天津与北京不同：北京是「区县台锁在 App 里」，天津是「**市级台也锁在 IPTV 地域内**」。
公网唯一可播的天津市台是咪咕分发的天津卫视；区级只有津南自建。
若后续要突破，只剩两条：① 有天津本地出口（家宽/云主机在天津）时重测 `live-bd.wisetv.com.cn`；
② 逆向万视达客户端证书 + 签名算法（易盾加固，成本高）。

---

## 0.17 2026-12-24 天津区县融媒官网补全 + 最终明确结论

补 §0.16 漏掉的一块：**逐区查融媒体中心官网**（之前只做了域名枚举和云图按名查，没逐区看官网）。

**16 区政府门户全量抓取**（`tools/_tj_gov16.js`）：16/16 全部 HTTP 200 可达，
但**没有任何一条 `.m3u8` / `.flv`**；6 个页面正文出现「直播/电视」字样，逐行核对（`_tj_gov_live.js`）
全是脚本里的无关文本，正文命中 0 行 → **区级政府门户没有电视直播入口**。

**区融媒体中心的真实载体全是 App，不是官网**：
| 区 | 官方渠道 | 有无公网流 |
|---|---|---|
| 津南 | 自建 `play.jinnantv.top` | ✅ **JNTV1/JNTV2 分片 200（复核通过）**；JNTV3/4 为 404，只有两套 |
| 武清 | 「美丽武清」App（含武清电视台新闻+电视频道） | ❌ 仅 App |
| 宝坻 | 「知宝坻」App + 公众号「手机台」 | ❌ 仅 App/微信 |
| 蓟州 | —（`jizhoutv.com` 是光伏公司，非官方） | ❌ |
| 其余 12 区 | 各自「北京XX」式政务客户端 / 津云区级频道 | ❌ |

**CDN 绕过尝试（`_tj_bypass.js`）**：津南流解析到 `120.233.3.156`，与万视达 `live2`（`120.233.3.170`）**同一 CDN 网段**（天津广电），
说明该 CDN 不是全站地域锁，而是**按 Host 配 ACL**。于是试了：
- 用津南 Host 打万视达 IP 的 `/TJIPTV/*.m3u8` → **404**（CDN 按 Host 路由到不同源，路径不通用）
- 津南路径套到万视达 IP + 津南 Host → 200（只能在津南自己的源上生效）
→ **无法跨 Host 取到市级台**。

### 最终结论：天津没有可再挖的公开资源了

| 资源 | 状态 |
|---|---|
| 天津卫视 | ✅ 已在库（咪咕 `pid=608831231`），实机可播 |
| 津南一套 / 二套 | ✅ 已在库，本次复核分片 200 |
| 天津新闻/文艺/影视/体育/科教/都市/购物（7 套） | ❌ 万视达 IPTV：天津 IP + mTLS 证书双锁，11 种签名全 403 |
| 天津少儿/国际/公共（3 套） | ❌ 云图连源都不给，无从下手 |
| 其余 15 个区县 | ❌ 门户无流、云图无条目、域名无自建、直播只在 App 内 |
| 公开 IPTV 源表（iptv-org 等） | 仅天津卫视 1 条，还是移动 CDN `39.134.115.163`，跨网超时 |

**新增 0 条，且判定为「无可挖」。** 除非满足以下任一条件，否则不必再花时间：
① 有天津本地出口 IP（家宽/天津云主机）→ 重测 `live-bd.wisetv.com.cn`；
② 逆向万视达的客户端证书与签名（易盾加固，成本高）；
③ 拿到某个区自己搭的流（像津南那样），只能靠本地线索，公网扫不到。

---

## 0.18 2026-12-24 津南二套「有声音黑屏」根因：源侧无视频轨（已移除）

**现象**：津南二套播放只有声音、画面全黑。

**根因（ffmpeg 实测，非播放器/编码问题）**：

| 频道 | 轨道 | 结论 |
|---|---|---|
| 津南一套 `JNTV1` | `Audio: aac 48kHz` + `Video: h264 (Main) 720x576 25fps` | 正常 |
| 津南二套 `JNTV2` | **只有 `Audio: aac 44.1kHz`，无 Video 轨** | 源侧只推了音频 |

`JNTV2.m3u8` 是单码率 master，`BANDWIDTH=176000`（176kbps）——就是纯音频码率，证明上游推流端没编码视频，
不是我们解析错、也不是 HEVC 不兼容（若真是 HEVC，ffmpeg 仍会显示 Video 轨）。

**处理**：CH 移除「津南二套」（条目原本还错标成 `1080p / HD`），CH 1199 → **1198**，天津只剩「津南一套」。

**判定口径补丁（重要，防止再犯）**：`tools/_judge.js` 之前只看「首个分片 200」就判 OK，
分片 200 只证明能下载，**不证明有画面**。现增加 `--video` 开关：命中 OK 后再用 ffmpeg 探测 2 秒，
只看轨道构成，只有音频轨的直接判 **AUDIO-ONLY**，不算可播：

```bash
node tools/_judge.js <list.json> --video
# OK         | 津南一套 | [VA h264 720x576] | ...
# AUDIO-ONLY | 津南二套 | [A]               | ...
```

**以后新频道入 CH 必须带 `--video` 跑一遍**，判据是 `[VA ...]` 而不是单纯 `seg=200`。

---

更新时间：2026-12-24 19:20
当前产物：`dist\win-unpacked\NetworkTV.exe`（2026-12-24 19:15:43 重打包：窗口可见性修复 + 北京区县结论，CH 1199 条）

## 0.10 2026-12-22 河南省级台补齐（方案 2，已落地 13 路 1080p）

**结论：河南省级台不用内嵌网页播放器，拿到了原生 1080p 流。** 用户给的「网页版可以内嵌」授权这次没用上。

**接口（逆向 `static.hntv.tv/kds` 的 `kds.05f27053.js`）**
- `https://pubmod.hntv.tv/program/getAuth/live/class/program/11/`，请求头 `sign` + `timestamp`。
- 签名试错过程：md5(n+t)、md5(t+n)、大写 MD5、sha1 全回 `{"code":-2,"msg":"sign签名校验失败"}`；
  **`sha256("6ca114a836ac7d73" + unix秒)` 通过**（hex 小写）。

**两套流的实测差异（关键）**
- `streams[0]`：`tv4b.hndt.com/tv/<id>_transios/playlist.m3u8?tokenhash=…` —— **一律 403**
  （带不带 token、http/https、Chrome/iOS UA、加 `Referer: static.hntv.tv` 都 403；边缘节点 `x-via: PS-CAN`，空 body）。
- `video_streams[0]`：腾讯云 `tvcdn.stream3.hndt.com` 或 `dxtx.hntv.tv`，`wsSecret/wsTime`（与 token 同为 4 小时窗口）——
  **13 路全部可播**，master 列表 200 后给带 `wsBindIP=2` 的二级地址，本机 IP 直取正常。

**实现**
- `main.js` 新增 `/hntv?c=<cid>`（也支持 `?n=<台名>`）：按名字/cid 选台 → 302 到 `/proxy?u=<video_streams[0]>`；
  列表缓存 20 分钟（`_hntvList`，并发合并到一次请求）。
- `getWithRedirects` 增加 Referer 规则：`*.hndt.com` / `*.hntv.tv` → `https://static.hntv.tv/`。
- CH 新增 12 条（河南都市/民生/法治/公共/乡村/电视剧/新闻/梨园/文物宝库/武术世界/国学/欢腾购物），
  河南卫视把原生 1080p 源插到首位（原 4 条兜底保留）。**CH 1175 → 1187 条。**

**踩到的两个坑**
1. CH 里最早用的是 `/hntv?n=<中文>`，`河南卫视`/`河南乡村` 起播失败（`rs=0`、无 src）；
   改 `?c=<cid>` 后正常。CH 里带中文参数的本地端点一律用数字 id，别赌编码链路。
2. `河南卫视` 起播直接跳到 `[play] -> yangshipin webview 600002525`，根本没走我们加的源——
   因为 `OFF_YSP` 里挂着它的央视频 pid，而该 pid 现在放不出来。**已从 `OFF_YSP` 删除河南卫视**，改走原生流。

**实测（打包后 CDP 逐个抽验，窗口前台）**
- 13 路里 12 路 2~3s 起播、0 卡顿 0 黑屏；`河南乡村` 偶发 12s 才起播（低码率 ~350kbps），连测两次都是 2s，属偶发抖动。
- 河南省级台此前只有 1 条「河南卫视」（576p、IPTV 中转），现在 13 路 1080p。

**区县结论不变**：河南县级融媒体只做 App 内活动直播，公网没有 24h 频道流（见 §0.9）。

---

## 0.9 2026-12-22 河南区县挖掘（结论：公网几乎无源，仅新增陕州综合）

**做法（可复用）**：
1. 云图 `/channel/get_df_channel_by_province?province=河南` → 135 条（省级/市级/县级），逐条取源共 122 个 URL，
   4 并发逐源「拉清单 + 下最后一片」算码率；
2. 大象融媒 SRS：`tvpull.dxhmt.cn:9081/tv/<id>-1.m3u8` 暴力枚举 id（10000-12999、100000-111999，共 5000 个）；
3. 河南联通 IPTV 节点 `124.90.45.52:9901/tsfile/live/<4位>_1.m3u8?key=txiptv` 枚举 0001-3999 并抓帧读台标；
4. 县级「云上X」App（河南大象融媒，包名 `com.xsrm.news.*`，域名 `xsrm.cn`）。

**结果**：
- 云图 122 个源：**404 73**（dxhmt 未推流）、DNS 死 25、超时 14、**403 4**（河南联通 `123.6.9.146`，地市源）、
  504 1，**在播 5 个**：上街 / 荥阳 / 新野 / 延津 / 永城新闻——全部已在库。
- dxhmt 5000 个 id：**在播 7 个** = 上述 5 + `10902`（龙华有线，库内）+ **`11203` = 陕州综合**（三门峡陕州区，1080p/25fps/1.2Mbps/7 片）。
- 河南 IPTV 节点 48 个在播频道全是央视/卫视/CGTN，**没有河南地市与区县台**。
- 镜像与市级源现状：`live.dxhmt.cn` 全站超时；`zhpull.dxhmt.cn` 解析成功但 TCP 无响应（安阳/濮阳/焦作）；
  `wshls.live.migucloud.com`（洛阳）不可达；`p6.vzan.com` NXDOMAIN（商丘）；`hebitv` 502（鹤壁）；
  `tvlive.zmdtvw.cn` 超时（驻马店）；开封 `tvpull 10200-2` 404；济源 `19001` 404。
- 县级「云上X」是统一后台，但 `xsrm.cn` 解析到 47.243.64.211 后不响应，拿不到统一频道接口；
  其推流入口就是 dxhmt，而 dxhmt 上县级只有个别在推。

**新增**：`["陕州综合","","河南","1080p","HD","http://tvpull.dxhmt.cn:9081/tv/11203-1.m3u8"]`（CH 1175 条）。

**实测**：窗口在前台时 25fps 连续出帧、ct 1s/s、无黑屏无卡顿（`blackdetect` 也 0 命中）；
窗口不可见（最小化/被遮挡）时 Chromium 停帧，会触发 `[black]` 误判并重建——日志里的 6 次黑屏是测试姿势造成的，不是源的问题。

**待修**：窗口隐藏时 `document.visibilityState` 在 webview renderer 里仍可能报 `visible`，
导致最小化时自伤（重建/报「源黑屏」）。建议主进程用 `win.isVisible()` 广播给页面，再决定是否判黑屏。

---

## 0.8 2026-12-22 假卡顿日志刷屏（时间轴基线失配）+ 单实例锁

**现象**：播「河南延津综合」（`tvpull.dxhmt.cn:9081/tv/10726-1.m3u8`）画面正常，但 startup.log 每秒一条
`[stall] 卡 94.0s 权重 8 … 卡顿分达标（转码中）→ 换备源 → 转码中无备源可切 → 续载 #1`，末尾 `[tr] ffmpeg eof sig=SIGKILL`。
用户观感流畅，与实际播放不符。

**根因**：卡顿判定用 `ct > S.lastPos + 0.3` 判「画面在前进」。转码会话被重建时 ffmpeg 输出从 0 重新开始，
`ct` 归零而 `S.lastPos` 仍停在旧位置（94s），条件永远不成立 → 被判成「已卡 94 秒」，每秒重复计分并触发换源。
`restartTr()` 只重挂 hls、默认「复用同一路转码输出，时间轴不会回到 0」，但会话被 SIGKILL 后新会话确实从 0 开始。

**修复（tv_ui.html stallTimer）**：`ct < S.lastPos - 5` 视为时间轴重置，按新 ct 重建 `lastPos/lastPosAt/stallSince`，
清 `_stallOpen/_trStallN/recovCount`，不计分，并打印 `[tl] 时间轴重置 ct=… 旧基线=… → 重建基线，不计卡顿`。

**单实例锁（main.js）**：在 `startProxy()` 之前 `app.requestSingleInstanceLock()`；拿不到锁直接 quit，
不再起第二套 6 个进程、不再先抢 8321；首个实例监听 `second-instance`，把已有窗口 restore/show/focus。

**验证（2026-12-22）**：
- 单实例：连续启动两次，第二次日志 `[app] 已有实例在运行 → 本次启动退出（不启动代理/窗口）`，进程数不变，窗口仍一个；
- 真播：河南延津综合 120s，起播 4s、117/120s、卡顿 0、黑屏 0、错误 0、缓冲 33s；
- 故障注入（CDP 置 `S.lastPos = ct + 900`）：日志 `[tl] 时间轴重置 ct=52.0 旧基线=951.8`，
  `[stall] 卡` 0 次、`无备源可切` 0 次，基线 3s 内回到 ct 并继续推进；
- 进程基线：正常运行 6 个（主 + GPU + 网络 utility + 音频 utility + 主界面 renderer + 常驻 webview renderer），
  同一父进程即单实例；此前「5 个」是 webview renderer 恰在重启窗口内的瞬时值。

---

## 0.7 2026-12-21 泰安/聊城直链尝试

**泰安（找到源，但只有 SD 可用）**
- 泰山网直播页 `http://live.1545ts.net/zhibotatv2.html` 里带出真实流：
  `https://tazszb.1545ts.net:19443/live/tatv01.m3u8`（泰安综合）、`.../tatv02.m3u8`（泰安2经济生活），
  **自签证书**，Chromium 会拒绝 → 在 `main.js` 的 `getWithRedirects` 里对 `tazszb.1545ts.net` 关掉证书校验，
  播放器统一走 `/proxy` 拿 http。
- 规格：tatv01 = 1920×1080 H.264 Main + AAC（≈3.0 Mbps，台标「泰安 综合」/《泰安新闻》）；
  tatv02 = 720×576 DAR 5:4 + AAC（≈2.2 Mbps）。
- 实测：**tatv01 带宽不够**（单连 746KB/2s 需 373KB/s，实测 190~400KB/s，缓冲只剩 0.1~1.9s，35s 处重建一次）→ 未加入；
  **tatv02 可用**（5s 精确推进、缓冲 5~8s、`err=0`）→ 已加入「泰安2经济生活」，山东 173 → 174。
- 服务器不支持 Range（只能单连），且并发一大就 404，`/tr` 走代理 12s 无分片、直连又撞自签证书，所以不套重封装。

**聊城（未找到）**
- `lcxw.cn` 是聊城新闻网（只有点播视频），`m.lcxw.cn` 是跳转壳，`lcbtv.com/lctv.com.cn/lcbtv.cn` 均不可达；
  litenews 里泰安/聊城一带（泰山频道 263、东昌 265、肥城 51、新泰 59、东平 187、莘县 183、茌平 31、高唐 43、临清 65）
  全部是「1 片 1s 1KB」占位或列表失败。聊城暂无源。

---

更新时间：2026-12-21 10:55

## 0.6 2026-12-21 山东 litenews 全量扫描（org 1~400）

- 扫出 **136 个有频道的 org / 294 个频道**，逐个验证流可用性后：**220 个返回「1 片 / 1s / 1KB」占位**
  （测试流、已停播、防盗链测试项混在一起，例如 org29 里全是「测试加密」「金山防盗链」之类），
  真正可播且 CH 未覆盖的只有 **6 个**（含海阳）。
- 本次新增 5 个，全部 **1920×1080**：
  - 德州临邑 `o=49&n=临邑一`（台标 LYTV +「临邑新闻」）
  - 菏泽鄄城综合 / 鄄城综艺 `o=141&n=鄄城综合频道|鄄城综艺频道`
  - 济宁邹城综合 / 邹城文化生活 `o=181&n=邹城综合频道|邹城文化生活频道`
- 实测（dev + CDP 各 60s）：1920×1080、5s 精确推进、缓冲 8~21s、`err=0`。
- 山东分类 168 → 173。

---

更新时间：2026-12-21 10:20

## 0.5 2026-12-21 补山东海阳台（litenews org 扫描法）

- 山东缺县级市：海阳（烟台）之前没有。litenews 的 `_orgid_` 是小整数，用并发脚本扫 org 1~400、
  按 `data[].name` 匹配关键字，命中 `ORG=255 / id=1 / 海阳综合`。
- stream：`https://blivealone302.litenews.cn/b255/<hash>/index.m3u8?t=…&k=…`，`t/k` 是短时效签名，
  不能写死，CH 里仍走 `/xha?o=255&n=海阳` 现解析。
- 规格：1280×720 / H.264 Main / AAC-LC 44.1k（无需 `/tr`），8s 分片。
- 实机（dev + CDP 100s）：每 5s 推进 5.0~5.1s，缓冲 22~30s，`err=0`，无卡顿；抓帧台标「综合」，确认是海阳台。
- 山东分类 167 → 168。

---

## 0.4 2026-12-20 湖南地市台深挖：张家界无源、衡阳两台接通

**张家界（结论：加不了，台在退出）**
- 云图按名全未收录；老官网 `zjjrtv.com`（爱视网）已不解析；现用站 `www.zjjnews.cn` 是 Nuxt SPA。
- 「视听直播」页走新华智云：`zhangjiajiefabu.media.xinhuamm.net/liveapi/live/getLiveList`
  （必须带 `x-requested-with: XMLHttpRequest`，否则 `no access!`），实测 liveState=1/2 列表全空；
  `channel/*`、`tv/*` 6 个路径全 404 —— 该平台只有活动直播，没有 24h 频道。
- 决定性证据：2025-07-28 起新闻综合/公共频道标清停播；2026-02-01 起公共频道整体停播，
  只剩新闻综合高清，且仅在湖南有线张家界网（96531）内落地。公网无出口。

**衡阳（已接通，1080p）**
- 发现 `https://live.hydst.com/live/` 是 ZLMediaKit 的 HLS 目录页，直接列出在用流：
  `hyzhpd`=衡阳新闻综合、`hywlfzpd`=衡阳文旅法治（另有 `hyzhgba`/`hyjtjjgba` 为广播）。
- 两个电视频道均 1920×1080 25fps ≈1.8 Mbps（分片 600~700KB/2.5s，下载 0.7~1.9s，余量充足）。
- **音频是 MP3 48k/64k**，Chromium MSE 不解 → 两条都走 `/tr`（`-c:v copy` + 音频转 AAC 128k），
  实测转封装片：H.264 High 1920×1080 + AAC-LC 128k。
- 实机验证（dev + CDP，各 100~120s）：5s 精确推进、缓冲 1.3~5.5s、`err=0`，无卡顿。起播约 10s。
- 湖南分类 22 → 24。
- 官网直播页 `hwd.hydst.com/live` 是 IIS 目录 403（不是 WAF）；官方 App「看衡阳」`com.dingtai.hengyang`。

## 0.3 2026-12-20 金鹰卡通/湖南教育台卡顿根因 + 湖南地市台接入（云图 tvId）

**根因（实测）**：`218.77.84.102:85` 上的湖南台单台就是 **1080p50 / 12 Mbps**（每片 2s ≈ 3.0 MB），
而这个节点对本机**单连接只给 60~130 KB/s**，聚合带宽实测：
8 路 3.8 Mbps / 16 路 6.5 Mbps / 32 路 12.3 Mbps / 48 路 13.9 Mbps。
即：12 Mbps 的流恰好等于「32 路并发」的极限（每片要 1.9s，而片长 2s），0 缓冲；
湖南教育台（8.4 Mbps）同测只有 4.4~6.3 Mbps，**根本喂不满**。代理侧 `lanes=min(12, 片长/110KB)`
只开 12 路（≈5 Mbps），所以这两台一直卡。结论：这台机器上 12 Mbps 的源无法做成流畅，
必须换低码率源 —— 已按此处理。

**修复**：
1. 金鹰卡通 → 主源换成 `120.198.95.220:9901/tsfile/live/1033_1.m3u8`（实测 720x576、2.7 Mbps，
   抓帧确认台标「金鹰卡通」），该 host 已在 `TR_HOSTS` 里 → 自动走 `/tr` 重编码（顺手把 4:3 的
   SAR 烤进像素、mp2 音频转 AAC）。原 1080p txiptv 留作第二源。
2. 湖南教育台 → 新增 `/kds?f=<文件名>&id=<频道id>`：91kds 专线上按「文件名+频道id」现签会话流
   （`jsbv1` / `hnjy` → 302 → 1280x720 25fps 2.1 Mbps，已实测）。原 1080p 留作第二源。
3. `_kdsBuild` 修一个真 bug：云图部分源尾巴挂 `@@Referer=...@User-Agent=...@@`（是给播放器的头），
   原来留在 URL 里导致取 id/算签名一起错，专线回 `sign error` —— 现在先截掉。

**实测（dev 实例 + CDP，150s 连续）**：金鹰卡通 785x576 / TR / ct 5s/5s 推进、0 次卡顿；
湖南教育台 1280x720 / 首帧 10s / 0 次卡顿。

**湖南地市台（照山东 `/xha` 的路子，走云图 App 接口）**：
- 新增 `/yt?n=<频道名>`：`channel/get_channel_id_by_name` 名称 → tvId（缓存 10min），
  再用既有 `/yt?id=` 取源。CH 里直接写台名。
- 新接入（均实测 720p/1080p、缓冲 10~20s、0 卡顿）：郴州新闻综合（720p）、郴州公共都市（1080p）、
  邵阳新闻综合（1080p）、邵阳文旅民生（1080p）。
- 死源未加：衡阳新闻综合/衡阳公共（专线 `playUrl error!`）、益阳公共（官方 `no stream`）、
  湘潭县/平江/汨罗（超时）、湖南经视/都市（专线 `playUrl error!`）。
- 顺带给 湖南都市/湖南电影/湖南电视剧 补了芒果TV备用源（`HNDSMPP360`/`HNDYMPP360`/`HNDSJMPP360`，
  实测 600~700 kbps 可播）：这三台原先只有 12 Mbps 单源，源喂不动时没有可降级的备源。

湖南分类 18 → 22。

## 0. 2026-12-20 湖南都市「播一段黑屏/重播一段」根因与修复

**现场日志**：`%LOCALAPPDATA%\NetworkTV\startup.log`，17:24:19 / 17:25:17 / 17:25:19 三次
`[video error] code=3`（MEDIA_ERR_DECODE）→ `[recover] 同源重建` → 重拉刚播过的分片（就是看到的"重复一段"）。

**根因（实测数据）**：湖南都市源 `218.77.84.102:85/tsfile/live/147/2003_1.m3u8` 是"裸切 TS"：
- 每片 2s/2960KB，但切片点不在关键帧上——分片头部 0.5~0.7MB（≈0.4s）没有任何 SPS/PPS/IDR，
  ffmpeg 下逐片解码直接报 `non-existing PPS 0 referenced` / `decode_slice_header error` / `no frame!`；
- 片尾还会截断半个 TS/PES 包（`bytestream -8`、AAC `Input buffer exhausted`）；
- 列表窗口只有 3 片（6s），MEDIA-SEQUENCE 还写成了最后一片的序号。

连续播放时解码器带着上一片的状态能勉强接上，一旦解码器被重置（起播/缓冲见底）就要吃没有
SPS/PPS 的片头，Chromium 直接抛 MEDIA_ERR_DECODE；旧逻辑只会"同源重建"，于是黑屏 + 重播。

**修复（通用机制，不针对频道号）**：
1. `tv_ui.html` 新增 `decodeFail()`：解码类致命错误（code=3 / bufferAppendError / fragParsingError）
   第一次就把该源切到本地重封装 `/tr`（`-c:v copy`，ffmpeg 按关键帧重切片，每片自带 SPS/PPS+IDR，
   画质不变）；重封装无输出则自动退回直连，不会把频道判死（`finishTrFail`）。
2. `tv_ui.html` 新增 `HLS_CFG_TR`：`/tr/` 输出是 1~2s 小片，5 片同步 + 40s 缓冲，避免贴直播边缘播。
3. `main.js` `trimLatestSegments`：修 `##EXT-X-VERSION:3` 拼写；**MEDIA-SEQUENCE 改成首片真实序号**
   （原来直接用源的错值，ffmpeg 会把整窗都判过期，`/tr` 一片都出不来：`Will reconnect … End of file`）。
4. `main.js` 转码参数：去掉 `-reconnect_at_eof`（HLS 输入带它会把 m3u8 当可续读字节流反复重连 EOF；
   实测同一源带它 0 片、去掉后正常）；默认 probesize/analyzeduration 64k/500k → 2M（裸切源否则认不出 H.264）。
5. `tv_ui.html` 切重封装前销毁旧 hls；`attachTr` 重置 `frmLast/frmAt` 基线，避免 MediaSource 换新后
   黑屏看门狗误判（帧计数从 0 重计）连环重挂；起播 12s 内不参与黑屏判定。

**验证**（dev 实例 + CDP 真实播放）：直连播 ~90s 出现 code=3 → 自动切本地重封装 → 恢复 1920×1080、
约 4s 缓冲、连续播 5min 无黑屏无重播。回归：CCTV-6 / 青岛新闻综合 `/tr` 仍正常出片；
218.13.138.139 带 at_eof 0 片、去掉后 26s 出 4 片。

## 0.1 2026-12-20 湖南分类补台

湖南本地台来自 txiptv 镜像 `218.77.84.102:85`（组 id = 146+(编号-2002)，覆盖 2001~2040，2012 起是央视）。
抓帧+实测确认：2001 湖南卫视 / 2002 湖南经视 / 2003 湖南都市 / 2004 湖南电视剧 / 2005 湖南电影 /
2006 湖南爱晚 / 2007 湖南娱乐 / 2008 金鹰纪实 / 2009 金鹰卡通 / 2010 湖南快乐购 / 2011 湖南教育台，全部 1920×1080。

- 新增：金鹰卡通、湖南教育台（各 1080p）
- 改名：`Hunan TV`→湖南卫视（走央视频 ysp，txiptv 作回退源）、`Hunan Economy Channel`→湖南经视
- 升级：湖南经视/娱乐/快乐购/金鹰纪实/湖南卫视 主源换成 txiptv 1080p（原 mgtv/vzan 留作备用）
- 湖南分类 13 → 15，全部实测可播（1920×1080；长沙新闻/政法/湖南国际 走本地重封装 1280×720）
- 市州台（岳阳/张家界/娄底/长沙各频道）公网源实测全挂：岳阳 404、张家界无响应、娄底 -138、长沙 aodianyun 403，
  暂无法补，需要另找源

## 0.2 2026-12-20 地市台走官方网页播放器

新机制 `OFF_WEB`（tv_ui.html）：电视台在「广电云」的官方频道直播间
（`web.guangdianyun.tv/tv/...`）直接用内嵌 webview 播放，裁剪点 `#videoPlayer`
（页面结构 `#videoPlayer > #videoBox > #videoInnerBox > video`），`S.offHost='gdy'` + `GDY_CSS`。
webview 起播约 2~3s，`ntv-offfail` 未触发就不会回退。

已接：
- 长沙新闻 → `https://web.guangdianyun.tv/tv/?id=346&uin=1648`（1280×720，实测在播）
- 岳阳新闻综合 → `https://web.guangdianyun.tv/tv/1699?uin=2193`（1280×720，官方只有“新闻频道”，公共频道没有网页直播）
- 株洲新闻综合 → `https://web.guangdianyun.tv/tv/2053?uin=1366`（864×480，源站即 480p）
- 益阳新闻综合 → 官网直链 `https://sms.yyrtv.com/hls/yyrtvnews/yyrtvnews_live.m3u8`（实测 1920×1080；
  必须带 `Referer: https://www.yyrtv.com/`，已在 main.js 的 proxy 里按 host 加 Referer）

调研结论：衡阳/常德/邵阳/郴州/永州/怀化/娄底/张家界/湘西 官网都只有活动直播（uin 类），没有 24h 频道流，
只能走各自 App/视频号，暂无可嵌网页。

湖南分类 15 → 18。

---

更新时间：2026-12-06 10:00（以下为旧记录）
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

---

## 18. 河南卫视「信号不稳定 · 自动重试失败」（2026-12-18 已修）

### 现象
打开河南卫视，转圈约 2 分钟后提示「信号不稳定 · 自动重试失败」。

### 真因（不是认证，也不是没节目）
原 4 路源实测：

| # | 源 | 实测 | 结论 |
|---|---|---|---|
| 1 | `183.239.248.218:8181/tsfile/live/0139_1.m3u8` | 分片 5.38MB/5s = **9.03 Mbps**，单连 3.7 Mbps，3 并连 7.9 Mbps | 活着，但码率超过本机链路能力 |
| 2 | `110.72.84.44:808/hls/49/index.m3u8` | 列表超时 | 死源 |
| 3 | `183.11.239.36:808/hls/51/index.m3u8` | 分片 5.05MB/5s = **8.48 Mbps**，单连 1.6 Mbps | 活着，同样喂不满 |
| 4 | `/migu?pid=790187291` | API `code=401 请更新至最新版本` | **不作结论**：全站 37 条咪咕源同时 401，见 §19，已恢复保留 |

关键：这两个活源都**不支持 Range**（返回 404），`downloadSeg()` 因此退回单连接，单连只有 1.6–3.7 Mbps，而播放需要 8–9 Mbps → 缓冲永远追不上 → 反复同源重建 → watchdog 判 `netRetry>=7` → 报「信号不稳定」。

### 修复
从 `ESP32-S3/step1_sources/github_m3u8_all.json`（37977 条）抽出 32 个河南卫视候选实测，找到可用低码率源：

```
http://124.90.45.52:9901/tsfile/live/0113_1.m3u8?key=txiptv&playlive=1&authid=0
```

- 编码 `h264 Main 720×576 25fps` + MP2 128k，总码率 **2.3 Mbps**
- **支持 Range（206）** → 代理可多连分片下载，3 并连 4.57 Mbps > 2.3
- 抓帧确认左上角台标就是「河南卫视」（`tools/_hn_f3.png` 已删，结论保留）

CH 顺序改为：新 576p 源 → 9 Mbps 1080p → 8.4 Mbps 1080p → 咪咕（保留，见 §19）。死源 `110.72.84.44` 已移除。

### 验证（真实播放器，CDP）
`node tools/_cdp_play.js 河南卫视 70`：起播 7s，**播放 64/71s，卡顿 0，错误 0**；应用自身日志只有 2 次 0.2–0.5s 的 `[stall]`，无 `[black]`/`[recover]`/换源。

### 遗留
- 缓冲区呈锯齿（0.6→18.8s 循环），说明 2.3 Mbps 对当前链路仍偏紧；播放器靠突发预取维持连续，偶发 0.2–0.5s 微卡。
- **咪咕源已恢复**：`pid=790187291` 仍在 CH 里排最后一位（第 4 路），未再删除。详见 §19。

---

## 19. 咪咕源全线 401（2026-12-18 进行中）

### 影响面
CH 里共 **37 条 `/migu?pid=` 源，35 个不同 pid**（CCTV 全套、各卫视、CGTN、地方台）。
不是河南卫视一个台的问题，不能按「某台 pid 失效」处理。

### 全量审计结果（`tools/_migu_audit.js`，当前 `MIGU_APPV=2600034600`）
37 条**全部** `code=401`，报错文案统一：

```
为了保障您的个人信息安全和更好的用户体验，请更新至最新版本
```

代表性样本（CCTV-1=608807420、CCTV-2=631780532、江苏卫视=623899368、江西卫视=783847495…）全部同样失败。

### AppVersion 阶梯探测（`tools/_migu_ver.js`，pid=608807420）
| AppVersion | 返回 |
|---|---|
| 2600034600（现值） | 401「请更新至最新版本」 |
| 2600037000 | 401「请更新至最新版本」 |
| 2600035000 / 2600035500 / 2600036000 / 2600038000 / 2600039000 / 2600040000 / 2600042000 / 2600045000 / 2600050000 / 2600055000 / 2600060000 | 401「节目异常，您可以观看其他精彩内容」 |

即：换版本只改变**报错文案**，没有任何版本返回 `urlInfo`。

### 关键判读（暂不下定论）
1. 两种文案都来自 `play.miguvideo.com` 的**业务 JSON**（能解析出 `code/message`），说明请求已到达咪咕服务端、签名格式被识别 → **不是链路层阻断**。
2. 但「请更新至最新版本」出现在 2600034600 / 2600037000，其余版本是「节目异常」；若纯属版本门槛，版本越高应越容易通过，实际不是 → **更像是服务端按「客户端指纹/签名/区域」综合判定**。
3. 因此目前无法区分三种可能：
   - (a) 咪咕废弃了这套 android 签名参数（`AppVersion + X-UP-CLIENT-CHANNEL-ID + sign` 组合）；
   - (b) 公司网络出口 IP 被咪咕限流/风控（用户提出的假设，尚未排除）；
   - (c) pid 本身批量失效（可能性最低，37 个同时失效不合理）。

### 未完成 / 下一步
1. **换网络复核**：在家宽/手机热点上跑一次 `node tools/_migu_audit.js`，若出现 `OK`，即证明是公司网络 IP 策略 → 代码不用改。
2. 若仍全 401：需要**重新抓当前有效的咪咕请求**（新版 APK 或网页播放器的 `playurl` 请求），拿到新的 `AppVersion`/签名参数/接口版本（可能是 `playurl/v2`），再更新 [main.js](file:///e:/Home%20PC/NetworkTV/main.js#L1983-L2035) 的 `MIGU_APPV` 与签名。
3. 长期方案（通用）：`/migu` 路由增加**失败自愈**——解析失败时记录该 pid 并回退到「频道名 → pid」的动态查询接口，而不是硬编码 pid；同时在 `MIGU_APPV` 失效时给出明确日志，避免静默降级成「源慢」。

### 本次改动
- 河南卫视 CH：`migu` 源已按要求**恢复**为第 4 路（此前误删）。
- 未改 `main.js`，未改 `MIGU_APPV`。
- 临时脚本 `tools/_migu_audit.js`、`tools/_migu_ver.js` 保留，供换网络后直接复跑。

### 19.1 结论修正：401 与网络无关，是 android 终端参数被拒（2026-12-18）

- 用户在**投影（家庭网络）**上播放咪咕卫视节目**正常**，同一批 pid 未变。
- 随后在**家庭网络**上重组复测（本轮所有测试都在家里网络，不是公司网）：
  同一 `pid=790187291` 只改客户端参数，结果如下——

| 终端（AppVersion 2600034600） | 返回 |
|---|---|
| `TerminalId: android` + `appCode: miguvideo_default_android` + UA okhttp | **401**「请更新至最新版本」 |
| `TerminalId: web` + `appCode: miguvideo_default_web` + Chrome UA | **200**，下发 `gslbmgsplive.miguvideo.com/wd-henanwssd-600/index.m3u8` |
| `TerminalId: tv` / `iphone`（同 AppVersion） | **200**，同一 host |
| web/tv + 2600055000 | 401「节目播出调整」 |

- 因此 §19 的三种可能里：**(a) 部分成立**——被废弃的是 `android` 这套终端组合，不是签名算法本身；
  **(b) 网络出口风控不成立**（公司网/家庭网都复现 401）；**(c) pid 批量失效明确排除**。
  结论：**不存在「所有 migu pid 都过期」**，禁止据此删除/替换/清理 CH 里的 migu 源。

#### 端到端实测（家庭网络，全部通过）
1. web 终端取地址 → 200；
2. master 列表：`gslbmgsplive` **302** → `hlsztemgsplive.miguvideo.com:8080`，跟随后 200 / 656 字节；
3. variant `01.m3u8`：**必须按 302 后的主机解析**，用原主机拼会得到非标准状态 **661**（Content-Length 0）；
   按最终主机取 → 200 / 6350 字节，直播列表，`BANDWIDTH=2084544`；
4. 首片 `...-01-3299741.ts`：**206**，前 8 字节 `47 40 11 1c ...`（TS 同步头）；
5. 走应用内链路 `/migu` → `/proxy` 同样取到 variant 200 / 分片 200（1.2MB，0x47 开头）；
6. 应用内真实播放（运行时把咪咕排到第 1 位，未改文件）：**起播 3s、88/90s、0 卡顿、缓冲稳定 20–30s**。

#### 代码改动（main.js）
- 新增 `miguResolveBy(pid, term)`，`TerminalId/appCode/UA` 按终端切换；
  `resolveMiguUrl()` 改为 **web 优先、android 回落**，失败信息同时带两端 code，便于区分 401/403。
- `/migu` 已是 `curlPlaylist` 跟随 302 后再 `rewritePlaylist(text, finalUrl, ...)`，
  variant 相对地址天然按最终主机解析，无需额外处理。

#### 全量复测（应用内 `/migu?pid=`，38 条）
- **34 条 OK**；4 条为 `code=403 节目播出调整，换个内容看看吧！`：
  江西卫视=783847495、陕西卫视=738910838、重庆卫视=738910914、青海卫视=947472506。
  这 4 条在 web/tv/iphone/android 四种终端下**全部 403**，属咪咕侧当前无节目授权，
  与 401 是两码事；源保留，由播放端切到其它源，不得删除。
- `tools/_migu_audit.js` 已同步改为 web 优先，避免再用 android 单跑出「全 401」的假结论。

#### 待观察
- 河南卫视 CH 内排序仍按规则「1080p → 其他高清 → 高清咪咕 → 标清」，咪咕排第 4。
  本轮实测 `#1`（124.90.45.52:9901/0113_1）列表可拉（7.8s），但分片当时全部挂死，
  `#2` 4976kbps（需 9027）、`#3` 166kbps，故纯链路可用的是 `#4` 咪咕。
  「#1 卡但能播、最后是否切到咪咕」需要在正常排序下再跑一次长观察确认。

### 19.2 19:10 会话复盘：其实切到了咪咕，但当时它是 401（2026-12-18）

`startup.log`（UTC，+8 = 本地）原样证据：

```
11:13:21 [play] 河南卫视 110.72.84.44:808/hls/49
11:14:03 [black] 3.5s 无新解码帧 → 整条链路重建
11:14:07 [src] black -> #4/4 http://127.0.0.1:8321/migu?pid=790187291
11:14:10 [hls error] networkError manifestLoadError fatal loaded=120 url=/migu?pid=790187291
11:14:23 [tr] ffmpeg ... Server returned 5XX ... /migu?pid=790187291   (重试 6 次)
11:14:57 [src] #4 判为暂时慢   [dead] 河南卫视 全部 4 路源无响应 reason=retry
```

结论：**播放器确实切到了第 4 路咪咕**，但那一版 `/migu` 还是 android 终端（§19.1 的 401），
返回体只有 120 字节报错 → hls manifestLoadError → 转码同样 5XX → 判死 → 全源不可用。
不是「没轮到咪咕」，是「轮到了、但那条路当时是断的」。§19.1 修完后该 pid 可正常出流。

#### 顺带修掉的两个缺陷（均已进包）
1. `S._forceTr` 换源/换台未清空：转码始终不出画面时，这个待学习的 URL 会残留，
   下一个频道一开播就把它记进 `ntv_forcetr`（日志 `[tr] 该源必须重编码，已记住 /migu?...`），
   导致之后进该源直接走 ffmpeg（多等 20s、还降画质）。已在 `playReal` 统一复位。
2. 卡顿时长计时起点错误：原来从 `waiting` 事件（`S.stallSince`）算，
   「缓冲见底 → 暂停 → 自动续播」这类停顿被记成 0.3s 微卡（权重 1，阈值 6 分 / 4 次），
   于是「卡了很多次也不降码率、不换源」。改为从「画面最后一次真正前进」（`S.lastPosAt`）算，
   复测同一次 11s 冻结立即计 10 分并触发切换（事件：`[stall] 卡 11.0s 权重 5 → 10 分（阈值 6 分）`）。

### 19.3 央视频（yangshipin）卫视源：花屏真因 = 视频加扰 + 播放器解扰依赖可写存储（2026-12-19）

- 央视频 web 的卫视频道按 pid 组织，共 30 个省级卫视（北京 600002309、河南 600002525、
  江苏 600002521、东方 600002483、浙江 600002520、湖南 600002475…），播放页
  `https://www.yangshipin.cn/tv/home?pid=<pid>`；**没有厦门卫视**。
- 央视官方 `vdnx` 接口（现有 `/cctv?c=`）只认 CCTV 码：拿 `hnws/dfws/zjws/jsws/bjws…`
  探测一律 `status=4 该视频不存在`，同一时刻 cctv1/cctv2 正常 → 卫视加不进 `/cctv`。
- 央视频直播地址走 `player-api.yangshipin.cn/v1/player/get_live_info` + 前端 wasm 生成的 `cKey`，
  不带 `cKey` 返回 `{"code":10016,"msg":"路由不存在"}`，不能直接拼 m3u8。

**花屏真因（推翻“明文 TS 只渲染坏”的猜测）**

1. 接口应答里每个档位都是 `"encrypt":2`。抓到播放器真正请求的
   `hlsliveali-cdn.ysp.cctv.cn/<64hex>/<id>_web.m3u8` 分片后逐字节验证：
   - 直连 CDN 与经 `/proxy` 的 md5 完全一致（`58ab5010…`），代理没有改坏数据；
   - TS 188 同步全对（20320/20320），PAT/PMT 正常（H.264 `0x1B` → PID 256，AAC → 257），
     PES 头正常（`00 00 01 e0`…），音频 ADTS 能干净解出；
   - **但视频 H.264 的 slice 载荷是加扰的**：`ffmpeg -i` 每帧 `concealing 7882 DC/AC/MV`、
     `error while decoding MB`，抽出的 I 帧是一张灰色空图。
   → 所以“分片是明文 TS”只看 0x47 起头是错的；和央视 `hls_cdrm` 一样是**视频 ES 加扰**，
   代理层无法解密（青岛的 ARCVIDEO-PROTECTED 有固定 key，央视频没有）。
2. 解扰在播放器里做：Edge 里 `SourceBuffer.appendBuffer` 收到的是 `video/mp4;codecs=avc1.640029`
   的 fMP4（`moof`，音频/视频两个 SourceBuffer），同一段解出来画面正常；
   Electron 里同样收 fMP4，但解出来和加扰 TS 一样报错（帧图 8.6KB 灰图 vs Edge 1.4MB 正常帧）。
3. Electron 侧的关键差异：页面抛 `Uncaught (in promise) UnknownError: Internal error.`，
   主进程同时在刷 `Could not open the quota database` / `Failed to reset the quota database`。
   这是 **userData/Cache 目录不可写**（当时在受限沙箱里跑）导致存储子系统起不来，
   播放器拿不到解扰所需数据，仍把未解扰帧塞进 MSE → 彩色噪点/纯绿花屏。
4. 验证：同一脚本只把 `app.setPath('userData', <可写临时目录>)` 换掉，异常全消失，
   截图里是正常画面（河南卫视台标 + 西游记）。**与 GPU 参数、Electron 版本都无关**
   （默认 GPU / `use-angle=d3d11` / `disableHardwareAcceleration` 三种都花屏；33 与 45 都花屏）。
5. 在真实应用（非沙箱、userData 可写）里用 `<webview>` 打开
   `https://www.yangshipin.cn/tv/home?pid=600002525` 实测：**画面完全正常**（河南卫视·西游记）。
   → 之前“央视频 webview 不可用”的结论是验证环境（沙箱里存储不可写）造成的误判。

**结论**

- 央视频卫视只能走内嵌官方页（webview）播放；`/ysp?pid=` 那条“抓 m3u8 交本地 hls.js”的路已删除——
  分片加扰，本地解码必然花屏。
- 用 webview 时的硬要求：userData/Cache 必须可写（打包版默认满足；不要在只读目录/受限环境跑）。
- 参考：青岛广电不是加扰而是 `ARCVIDEO-PROTECTED` 固定 key 封装，所以在代理层 `qtvDecrypt()` 解掉即可，
  与央视频/央视这类“播放器内解扰”是两种不同解法。
- 厦门广电 `www.xmtv.cn` 只有 IPv6、强制 HTTPS，本机连不上；央视频也没有厦门卫视。

**接入方式（2026-12-19 已实现）**

- `tv_ui.html` 新增 `OFF_YSP`（频道名 → pid），和央视 `OFF_NAME` 同一套机制：
  `play()` 遇到这类频道跳过 `/probe` 直接进官方页；`playReal()` 里 `showOff()` 支持完整 URL，
  按 URL 记住 `S.offHost`（`cctv` / `ysp`）切不同裁剪 CSS；官方页不可播时 `offFail()` 照旧回退 CH 里的普通源。
- 裁剪：央视频页保留 `.video-con`（`video` 所在容器）并把它和 `video` 都拉成 fixed 全屏，
  站点导航/右侧卫视列表用 `body *{visibility:hidden}` 隐藏；实测铺满窗口、画面正常。
- `tv_preload.js` 的“页面加载完没 video 就回退”规则改为只对央视生效（央视频是 SPA，
  否则页面一 complete 就被判失败）；央视频侧改为 20s 仍无画面（`videoWidth==0`）或 `video.error` 才回退。
- 已接入 29 个卫视（含按需回退）：23 个实测当前有信号（1080p、currentTime 前进），另 6 个
  （吉林 600190405、陕西 600190400、甘肃 600190408、宁夏 600190737、青海 600190406、西藏 600190403）
  的 pid 平时没有播放器、只在节目时段起播（白天看到过青海卫视），按用户要求先接上，
  官方页无信号时走 `offFail` 回退到后面的普通源——实测青海卫视：`-> yangshipin webview`
  → 约 10s `[off] 官方页不可播 → 回退普通源` → 回到 `#1` 的 IPTV 源。
- 回退时延：央视频页 10s 内没挂上 video 元素即判失败（`tv_preload.js`），有 video 但 20s 仍无画面也判失败。
- 天津：旧码 `600002137` 起不来，实测要用 `600152137`。
- **更正（2026-12-20）：央视频网页版是有 CETV-1 的**。之前"网页版没有教育台"的结论是错的，错在只枚举了 CCTV 标签页、
  只用撞库方式找 pid。CETV-1 就在"电视"页的**卫视**标签里，名字是「中国教育电视台1频道」，点开后地址栏
  `pid=600171827`；实测 1920x1080、`readyState=4`、截图有 CETV 1 台标 +「直播」角标。
  现 `OFF_YSP['中国教育1']='600171827'`，已应用内验证（guest 1920x1080、rect 铺满 1266x763）。
  CETV-2~4 不在央视频网页版（`600171828` 起的 pid 无效，打开会回落默认频道列表）。
- **中教台官网现在的"直播"接口是坏的（2026-12-20 复测）**：`app.cetv.cn/video/player/getcontrol?stream_id=185/222/270/188&site_id=10001`
  全部返回「id为X的开启了虚拟播控的直播流未找到」，`/video/player/stream` 返回 `[]`，`/video/player/playbill` 返回
  「stream 未找到」，`/video/player/video?...&type=stream` 只剩 `{"status":1,"vid":X}`。所以官方播放器永远停在
  「视频地址获取中..请稍后」。
- 频道页（`www.centv.cn/cetvN/index.html`）里确实有画面，但**放的是固定录像片段，不是直播**：
  CETV-1 → `fs/transcode/20250312/…transv.mp4`、CETV-2 → `fs/livecut/20251203/iLiHmAgk.mp4`（19:59.96）、
  CETV-3 → `fs/livecut/20250626/HGpQBocf.mp4`（29:59.96，内容为 2025 高招咨询大直播、台标仍是 CETV 1）、
  CETV-4 → `fs/editor/20261020/…split….mp4`（仅 23.12 秒）。页面脚本只把 http 升级成 https，不会换成当日流。
  这也是此前"官网播放器坏了"和用户"官网上能播"两种说法都成立的由来。
- **接入策略（2026-12-20 定稿）**：CETV-1 走央视频真直播（1080p）；CETV-2 / CETV-4 保留咪咕真直播
  （`923287211` / `923287339`，实测 1280x720、抓帧有 CETV 2 / CETV 4 台标 + 咪咕角标）；
  CETV-3 没有任何直播源（咪咕 `923287150~400` 段只有 cetv1/2/4；`117.161.133.51`/`111.63.117.13` 的 G_CETV-3 本机不可达；
  `38.75.136.137:98` 返回「频道 cetv3 没有配置任何服务器」；`206.187.210.30` 返回 `playUrl error!`），
  只能内嵌官网频道页当兜底画面（`OFF_CETV` + `CETV_CSS`，裁剪点 `#main .play-box`，实测铺满 1266x763）。
- 中教台页面的坑：播放器在跨域 iframe（`video.cetv.cn`）里，父页 `document.querySelector('video')` 恒为 null，
  所以 `tv_preload.js` 必须用 `isCtv` 分支改成看 `iframe.play_iframe` 的 src 是否以 `.mp4` 结尾，否则 10s 就被误判失败。
  另外 `.col.video` 里包含右侧「推荐视频」列，裁剪要落到 `.play-box`，裁 `.video` 会把推荐列表一起留下。
- 央视备份源（`OFF_ALT`）：`tv.cctv.com` 官方页判失败时，先换央视频同名频道，两个官方页都不可播才回退第三方源。
- **CCTV 全部 pid 已取全（2026-12-19）**：央视频"电视"页的频道列表在页面里就有（`/tv/home?pid=<任意 pid>` 右侧
  `.tv-main-con-r-list-left-imga` 列表项），逐个点开后读地址栏 `pid` 即可，不需要撞库：
  CCTV1 `600001859`、CCTV2 `600001800`、CCTV3 `600001801`、CCTV4 `600001814`、CCTV5 `600001818`、
  CCTV5+ `600001817`、CCTV6 `600001802`、CCTV7 `600004092`、CCTV8 `600001803`、CCTV9 `600004078`、
  CCTV10 `600001805`、CCTV11 `600001806`、CCTV12 `600001807`、CCTV13 `600001811`、CCTV14 `600001809`、
  CCTV15 `600001815`、**CCTV16-HD `600098637`**、CCTV16(4K) `600099502`、CCTV17 `600001810`、
  CCTV4K `600002264`、CCTV8K `600156816`；CGTN 系 `600014550` / 法语 `600084704` / 俄语 `600084758`
  （阿拉伯、西语、纪录三个当前 `videoWidth=0` 无信号）；风云/第一/怀旧剧场（限免）`600099658` / `600099655` / `600099620`，
  其余标记 VIP 的几个当前都无信号。
  已写入 `OFF_ALT`（CCTV-1~17、5+、9(576i)）。实测 CCTV-16 官方页 `tv.cctv.com/live/cctv16/` 本身可播（1080p），
  央视频 `600098637` 是它的官方备份。
- **CCTV-4K / CCTV-8K 已可用**：这两个频道原来只有 `dead:` 源头（一直提示"源暂不可用"），
  现在写进 `OFF_YSP`（`600002264` / `600156816`）直接走央视频官方页；`playReal()` 的 `dead:` 判定已改为
  「有官方页就先走官方页」，实测应用内打开 CCTV-4K：`offHost=ysp`、guest `videoWidth=1920`、画面铺满（CCTV 4K 超高清台标）。
- 教训：央视频页 `pid` 不是只有卫视能用，CCTV 频道同样是 `?pid=`；此前把 `600098637` 判成"APP 直播间、网页不认"
  是探测方式错误（当时抓的是另一个 iframe/首页 target），**不要用一次 DOM 取不到就否定用户给的地址**。
- **卫视接入复核（2026-12-20，全部逐台跑了一遍）**：央视频"卫视"标签页的列表项类名是
  `.tv-main-con-r-list-left-imgb`（`...-imga` 是 CCTV 那一列，别抓错），共 25 个台：
  北京 `600002309`、江苏 `600002521`、东方 `600002483`、浙江 `600002520`、湖南 `600002475`、
  湖北 `600002508`、广东 `600002485`、广西 `600002509`、黑龙江 `600002498`、海南 `600002506`、
  重庆 `600002531`、深圳 `600002481`、四川 `600002516`、河南 `600002525`、福建东南 `600002484`、
  云南 `600190402`、贵州 `600002490`、江西 `600002503`、辽宁 `600002505`、安徽 `600002532`、
  河北 `600002493`、山东 `600002513`、天津 `600152137`、新疆 `600152138`、中国教育电视台1频道 `600171827`。
  逐个在应用内验证：`offHost=ysp`、guest `1920x1080`、`currentTime` 前进。新疆卫视原先漏接，已补 `600152138`。
- 旧 `OFF_YSP` 里的 吉林 `600190405` / 陕西 `600190400` / 甘肃 `600190408` / 宁夏 `600190737` /
  青海 `600190406` / 西藏 `600190403` 全是无效 pid（打开会回落到默认 CCTV 列表，`videoCount=0`，
  对照云南 `600190402` 能看到卫视列表），已从 `OFF_YSP` 删除，这几个台继续用 CH 里的自有源。
  央视频网页版没有的卫视（南方/三沙/延边/安多/兵团/厦门/农林/深圳4K/东方4K 等）同理只能用自有源。
- 复核工具：`node tools/_cdp_ysp_all.js 12 9222`（逐个打开 `OFF_YSP` 里的频道，打印 host / off / fail 与
  guest 的 `videoWidth/readyState/currentTime`，能一次看出哪个台没真正走央视频）。
- 回归：CCTV-13 仍走 `tv.cctv.com` 官方页；未收录的卫视（如吉林卫视以外的普通台）照旧走 `/migu` + hls.js。







## 山东省级地面频道（2026-12-22 打通，/iqilu 端点）

**结论：齐鲁网 v.iqilu.com 的 H5 播放器在非无头环境下可正常起播，其签名接口可完全本地复现，深圳直连可用。**

接口链路（逆向自 `custom/v/zhibo/js/time-shifting-local.js` 的 `b()`/`D()`）：

1. `GET https://feiying.litenews.cn/api/v1/auth/pulse` → `{data:{a:AES key, b:签名盐}}`（实测固定，但每次重新取）
2. `s = md5(_pdCid + 毫秒 + b)`
3. `POST .../auth/exchange?t=<毫秒>&s=<s>`，body = `AES-128-CBC({"channelMark":"<cid>"}, key=a, iv=utf8("0000000000000000"))` 的 base64
   必带 `Content-Type: text/plain`、`Content-Length`、`X-Requested-With: XMLHttpRequest`、`Referer`、`Origin`
4. 响应为同一套 AES 加密的 `{"code":1,"data":"https://...playlist.m3u8?k=&t="}`

**三个必须踩到的坑**（缺任一都拿不到地址）：
- 缺 `X-Requested-With: XMLHttpRequest` / 缺 `Content-Length`（走 chunked）→ `参数类型不正确`
- `channelMark` 传成数字（不是字符串）→ `md5 check fail!`
- IV 是 16 个 ASCII 字符 `"0000000000000000"`，不是 16 个零字节

cid 对照：sdtv 24581（山东卫视，已有央视频源，**未改动**）/ qlpd 24584 / typd 24587 / yspd 24590 /
zypd 24593 / shpd 24596 / nkpd 24599 / ggpd 24602 / sepd 24605。国际频道 gjpd 页面 301、居家购物 gwpd 无 `_pdCid`，两者无 cid，未加。

**签名有效期分两种**（决定缓存策略，`IQILU_CACHE` 取 45s）：
- `tstreamlive302.iqilu.com`（齐鲁/农科/生活/综艺/文旅/体育休闲）：5 分钟以上仍有效
- `streamlive302.iqilu.com/21/...`（新闻/少儿，多码率 master → 100ycdn 变体）：约 20~30 秒后 403

实机回归（CDP，源#1，观察 35~61s）：

| 频道 | 起播 | 播放 | 卡顿 | 备注 |
|---|---|---|---|---|
| 山东齐鲁 | 2s | 59/61s | 0 | 960x540 ~1.3Mbps |
| 山东新闻 | 2s | 44/45s | 0 | master 嵌套，签名短 |
| 山东农科 | 4s | 37/40s | 0 | |
| 山东生活 | 5s | 27/35s | 1 | |
| 山东综艺 | 4s | 32/35s | 0 | |
| 山东文旅 | 2s | 56/61s | 0 | 首测起播抖动，延长后 0 卡顿 |
| 山东体育休闲 | 4s | 32/35s | 1 | |
| 山东少儿 | 7s | 52/61s | 3 | 1920x1080 ~5.6Mbps，带宽偏紧，偶卡 |

`/tr?u=<iqilu 地址>&x=1` 已验证可对少儿转码（200 + m3u8），需要时可在 CH 里加为第二源。


## 公司/校园网络按域名拦截：归因与治理（2026-12-23）

§9「网络限制」记的是同一类现象，但当时只有「RST 很怪」的定性，没有判定方法，也没有让代码区分，
结果在公司网里调试时好源会被记成死源、网关拦截会被当成源站下线。本节把它收口。

### 判据：对照法（不要单点下结论）

1. 先测对照站（`www.baidu.com`）。对照也不通 = 整体断网，本轮任何失败都不采信。
2. 对照通、目标不通，且失败形态是 **ECONNRESET / TLS 握手超时 / EAI_AGAIN**（未拿到任何 HTTP 响应）= 链路侧拦截。
3. 拿到 HTTP 响应头（哪怕是 403/404）= 源侧问题。`403 + Server: Server + content-length: 0 + CORS 头`是 CDN 签名拒绝，不是网关。

一句话：**能不能拿到 HTTP 状态行，决定这是网络问题还是源问题。**

### 实测画像（2026-12-23，深圳电信出口 183.62.66.131，DNS 10.10.8.8 联想内网）

| 域名 | 结果 | 定性 |
|---|---|---|
| www.baidu.com | TLS ok / 200 | 对照正常 |
| app.litenews.cn | ECONNRESET（41ms 即断） | **链路拦截** |
| v.91kds.com | ECONNRESET（253ms）；云主机（阿里云北京）同样 code=000 | **域名侧失效，不是网关**——历史把它记成「公司网 RST」是误判 |
| stream3.hndt.com | TLS 超时（8s） | **链路拦截** |
| alivealone302.litenews.cn | TLS ok / 403 | 源侧（根路径 403 属正常） |
| tstreamlive302.iqilu.com | TLS ok / 404 | 源侧（根路径 404 属正常） |
| dspull.ijntv.cn | 证书正常 / 403 + CORS | 源侧 CDN 签名拒绝 |

结论：拦截是**按域名（SNI/HTTP Host）精准挑选**，不是整站封。同域不同子域（`alivealone302` 通、`app` 不通）也能分开，
所以「litenews 被封死」这种整体判断是错的。

### 双出口对照法（单点判断会错）

只在一个网络上测，分不清三种情况：公司网关拦、目标域名废、目标服务器拒。必须拿第二个出口做对照（云主机 vm，出口阿里云北京 182.92.61.42）：

| 现象（公司网） | 云主机 | 定性 |
|---|---|---|
| ECONNRESET / TLS 超时 | 能拿到任意 HTTP 响应 | 公司网关拦（app.litenews.cn：公司网 RST，云主机 403） |
| ECONNRESET / 000 | 同样 000 | 域名或目标侧失效，与公司网无关（v.91kds.com） |
| 403 | 同样 403 且响应头一致 | 源站/CDN 签名拒绝（dspull.ijntv.cn 两边都是 envoy 403 + content-length:0） |

tools/net_probe.js 的「不可达」只表示这一个出口连不上，定性必须配云主机对照。

### 三重落地（已实机验证）

1. `main.js` 启动 4 秒后跑 `netSelfCheck()`，日志打一行：
   `[net] 警告 当前网络疑似按域名拦截 -> app.litenews.cn(ECONNRESET), ...`（全通时打「基线自检正常」）
   基线域名清单在 `NET_BASELINE_HOSTS`，新增可疑域名时加进去即可。
2. `main.js` 的 `/proxy` 播放列表失败分层：拿到 4xx 原样透传 `playlist unavailable: HTTP 403`；
   没拿到响应的打前缀 `net-block? playlist unavailable: read ECONNRESET`，并在日志写 `[proxy][net-block?] ... <- <url>`。
   **看播放端返回值就能立刻分出是网关还是源站。**
3. `channel_sync.js` 月度复核加网络守卫：开跑先做基线，若存在被拦域名，则
   - 失败不计入 `fails`（不改状态，避免把好源标死）
   - 本轮 `removed` 强制为空（不移除任何频道）
   - 日志：`[sync] WARN 当前网络疑似按域名拦截：... → 本轮失败不计入失效、不做移除`
   对照站也全不通时直接 `aborted: offline`，整轮跳过。

### 用法

```bat
:: 换网络（公司/家里）后想确认环境
node tools\net_probe.js www.baidu.com app.litenews.cn v.91kds.com stream3.hndt.com
```

输出每行的 TLS 结果、HTTP 码、服务器头，末列直接给「链路拦截 / 源侧HTTP403 / OK」。
把要验的域名追加在后面即可，不限个数。

### 纪律

- 公司网络下任何「源失效」结论都必须在日志/返回值里确认不是 `net-block?`。
- 反过来也不能把公司网的失败当证据去删源（这项已由 channel_sync 守卫强制）。
- 历史上「济南 live/tv/zb 子域 403/503」「咪咕 401」这类结论，凡是在公司网得出的，都要在家网或异网复测后才算数（咪咕已复测推翻过一次）。


## 济南历城入库 + 频道搜索（2026-12-23）

### 历城：为什么写成 /xha 而不是静态地址

历城的流在 `alivealone302.litenews.cn/97/59b826d3afef4500aa58511b9e82736c/playlist.m3u8?k=...&t=...`，
其中 `t` 是过期时间戳，实测约 1 天就失效（昨天扫的 `t=1797952492` 今天已 403）。所以不能把带签名的地址静态写进 CH。

CH 里写成签发端点：

```
"济南历城" | "" | "山东" | "720p" | "SD" | http://127.0.0.1:8321/xha?o=261&n=历城
```

`/xha` 每次播放实时向 `app.litenews.cn/v1/app/play/tv/live?_orgid=261` 取当前会话流（缓存 60s），签名永远是新的。
分辨率标 720p 是待实测的占位，channel_sync 月度复核会用 ffmpeg 解帧自动校正。

公司网实测：`/xha` 返回 502 `read ECONNRESET`，日志 `[xha][fail] org=261 n=历城 : read ECONNRESET`。
这是网关 RST `app.litenews.cn`，**不是台死了**——换到家宽/能过白名单的出口即可播。

同时修了两处：
- `_xhaResolve` 加 `timeout: 6000` + 显式 `rq.on('timeout')`，避免网关半开连接把请求挂死
- 失败分支打 `[xha][fail]` 日志（原来失败无声，只有前端报 manifestLoadError，看不出原因）

### 拦截是间歇性的

同一台机器、同一分钟：`net_probe` 这次跑 `app.litenews.cn` TLS 握手成功，`/xha` 同一时刻 ECONNRESET。
说明网关不是稳定黑名单，更像概率性/会话级 DPI。所以**任何单次探测都不能当结论**，判断源死必须多次 + 双出口。

### 频道搜索（tv_ui.html）

1196 个频道，加搜索框：

- 位置：顶栏右侧、时钟左边；`🔍` 图标 + 输入框 + `×` 清除
- 快捷键：`/` 聚焦；输入框内 `Enter` 直接播第一条命中；`Esc` 清空并退出输入
- 过滤规则：跨分类全表搜，台名**和**分类名都参与匹配（所以搜「山东」= 列出山东全部 184 个台）
- 命中数显示在搜索框下方：`命中 N 个频道`；无结果显示 `命中 0 个频道` 且网格为空
- 输入框内按键不劫持全局导航（方向键/Backspace 正常编辑），出框后恢复遥控器逻辑

实测（CDP，1196 频道）：

| 操作 | 结果 |
|---|---|
| 搜「济南」 | 9 个，历城排第一 |
| 搜「山东」 | 184 个，含历城 |
| 搜「zzzzz」 | 0 个，提示「命中 0 个频道」 |
| 清空 | 恢复 1196，分类过滤仍正常（山东 183 + 历城） |
| 搜「历城」+ Enter | 直接进播放器，S.cur 指向历城 |

## 济南市级频道挖掘（2026-12-23，全程实测）

### 一、趣看平台接口参数已全部打通（此前一直"服务异常"的真正原因）

此前 `getRoomDetails` / `queryLivePageList` 一直返回 `{"code":1,"message":"服务异常"}`，根因是**缺 `userId`**，不是缺 `_id`。

从 `www.ijntv.cn/_nuxt/entry.81246a3f.js` 的 `jr.COMMON_PARAMS` 挖到完整公共参数：

```
BASE_API = https://quehuamtydazzle.ijntv.cn
appCode  = JN     （官网）/ FABU_YUNSHI（移动端H5、鹊华视频）/ JNXWW
companyId= 58CE1F28EF5E42F6
productId= BF96FCFFC0B742748464BD43136DFD55
serviceCode = YUNSHI_XSGL
userId   = 07DE0C1CBDEB45A49683784284A049CC   <- 缺这个一律"服务异常"
```

带上 userId 后三个接口都正常：

| 接口 | 结果 |
|---|---|
| `api/liveRoom/info/v1/getRoomDetails?roomId=` | code=0，data 恒为 `{}`（roomId 不存在也返回成功空对象，没有校验意义） |
| `api/xy/toc/v1/tvPlusQueryPage?currentPage=1&pageNum=10` | code=0，**totalRecord=0，results=[]** |
| `api/xy/toc/v1/queryLivePageList?currentPage=1&pageNum=100` | code=0，**totalRecord=527**，翻 6 页全量拉完 |

`queryLivePageList` 的 527 条**全是活动直播**（新闻发布会、记者节、主持人大赛），没有一条是常设电视频道；`liveStatus=live` 的只有 2 条。全量存档 `tools/_jn_live_all.json`，拉取脚本 `tools/_jn_live_scan.js`。

结论：**趣看平台上没有济南广电的常设频道直播**。官网 `/live/` 那个 iframe 传的是 `_id=index.html`，SPA 拿它当 roomId，必然空。

### 二、官网唯一播放域名 quehuamvc.ijntv.cn 已全站拒绝（站点侧，不是本地网络）

移动端 `pages-live-tvLive` chunk 里硬编码的默认源：

```js
const e = "https://quehuamvc.ijntv.cn/loopvideo/03905444d565e82c4eda566afa18608e.m3u8";
const t = Math.round(Date.now()/1000);
const r = md5("24cf03ec5ba91ad4954b6b69d8cba3f5" + t);   // tk=md5(secret+t)
const a = e + "?tk=" + r + "&t=" + t;
```

签名算法已复现（`tools/_signed_url.js`），但请求结果：

| 条件 | 结果 |
|---|---|
| 深圳公司网 curl，带 tk 签名 | 418 CloudWAF「您的请求疑似攻击行为」 |
| 深圳公司网 curl，根路径 `/` | 418 |
| 阿里云北京主机 curl，带签名 | 418 |
| headless Chromium（真浏览器、真 TLS）直接打开 | 418 |
| headless Chromium 打开根路径 | 418 |
| 强制 IPv4（157.255.138.x） | 502 openresty |

三出口 + 真浏览器 + 连根路径都 418 → **WAF 对全网关闭了这个域名**，不是我们这边的问题。签名算法虽然拿到了，域名本身没用了。

### 三、济南市级台的真实流 id 全部挖出来了，卡在广电自己的 CDN 签名

云图/小优平台（`nowtv-new.xiaoyouzb.net`）里济南市级台的 contentId 与解码后的源：

| 台 | tvId | 解出的源 | 最终落点 |
|---|---|---|---|
| 济南新闻综合 | 90590 | `v.91kds.com/b7/sdjntv.m3u8?id=sdjnxw&pwd=jsdecode` | dspull **1541.m3u8** |
| 济南都市 | 90591 | 同上 `id=sdjnds` | dspull **1607.m3u8** |
| 济南影视 | 90592 | `id=sdjnyshd` + `hoge.m3u8?ip=sdjntv&id=212` | dspull / playUrl error |
| 济南生活 | 90593 | `id=sdjnsh` | dspull **1615.m3u8** |
| 济南少儿 | 90594 | `id=sdjnse` | playUrl error |
| 济南商务 | 90595 | `080880qazwsx.ve5.aihost10.top/jntv.php?id=10` | 域名已无解析（exit 6） |
| 济南娱乐 | 90596 | `ymsn.mycloudnas.com:18889/udp/239.253.242.250:8000` | 组播转单播，仅内网 |

`/yt?id=905xx` 这条链在本项目里是通的：KDS 专线重写 → `http://121.199.48.54/live1/sdjntv.m3u8?id=<流id>&...&sign=<md5>` → 302 → `https://dspull.ijntv.cn/ijnlive/<n>.m3u8?hwSecret=<64hex>&hwTime=<8hex>`。

**卡在最后一步**：dspull 恒返 403（`Content-Type: application/vnd.apple.mpegurl`、`content-length: 0`、带 CORS 头）。

排查结论 —— 不是过期、不是头、不是出口：

- `hwTime=6b2b9497` 解码 = 1798018199，请求时时间戳 1798018386，**只差 187 秒**，签名是实时新鲜的
- 四组请求头（无头 / ijntv Referer / m.ijntv Referer / nowtv Referer + okhttp UA）全部 403
- 无签名、假签名同样 403
- `hwSecret` 是 64 位 hex（sha256 量级），无密钥无法自行续签
- 与历史双出口结论一致：CDN 侧签名校验拒绝，换网络不解决

### 四、公开 IPTV 源在深圳全部不可用（实测，不是推断）

全网收集到的济南市级台公开地址，逐个实测（10 秒超时，IPv4 强制）：

| 运营商 | 地址形态 | 深圳实测 |
|---|---|---|
| 山东移动 | `ucdn.sd.chinamobile.com:8089/00/SNM/CHANNEL00000061|62|63|4000/index.m3u8` | 000 超时 ×4 |
| 山东电信 | `221.0.78.198:1681/hls/10279|10280|10281|10285/index.m3u8` | 000 超时 ×4 |
| 山东联通 | `124.128.73.58:9901/tsfile/live/1003_1.m3u8` | 000 超时 |

运营商内网 CDN，跨省无路由，属预期。

### 五、当前结论

济南市级 5 个台（新闻综合 / 都市 / 文旅体育 / 生活 / 少儿）在深圳公网**暂无可播源**，两道墙：

1. 官方自建 CDN `quehuamvc.ijntv.cn` 被 WAF 全站关闭（网站侧已停播）
2. 广电 CDN `dspull.ijntv.cn` 需要 hwSecret 签名，云图平台能给出签名但 CDN 判定 403

已入库的只有历城（区县，走 `/xha?o=261`，公司网被 RST，家宽可播）。

### 六、新增/改动文件

- `tools/_jn_live_scan.js` — 全量拉 queryLivePageList（带 userId），存 `_jn_live_all.json`
- `tools/_jn_dec2.js` — 按 main.js 的 `_ytDec` 规则解码云图 data，列出全部源
- `tools/_signed_url.js` — quehuamvc 的 md5 签名复现（域名已废，留作记录）
- `tools/_jn_yt_src.js` / `_jn_yt_decode.js` / `_jn_yt_src_out.txt` — 云图取源与解码中间产物

## 历城播不了的两个原因（2026-12-23 家宽实测，深圳移动 120.231.206.156）

### 一、我们的 bug：litenews 接口参数改名了

`main.js` 里 `XHA_API` 原本写的是 `.../v1/app/play/tv/live?_orgid_=<org>`，平台把参数名改成了 `orgid`（无下划线）。

实测同一时刻、同一台机：

| 请求 | 返回 |
|---|---|
| `?_orgid_=261` | `{"code":1,"data":[],...}` → 代码判 no stream → `/xha` 502 |
| `?_orgid=261` | `{"code":1,"data":[],...}` → 空 |
| `?orgid=261` | `{"code":1,"data":[{"name":"历城新闻综合","stream":"https://alivealone302..."}]}` → 有数据 |

已改 `main.js:1477`：`_orgid_=` → `orgid=`（备份 `main.js.bak_orgid`）。改后 `/xha?o=261&n=历城` 恢复 302，日志 `[xha] 261/历城 -> ...`。

### 二、上游问题：历城这条流在 CDN 上 404（已停播级别，不是网络）

修好参数后能取到地址，但地址本身 404：

```
https://alivealone302.litenews.cn/97/59b826d3afef4500aa58511b9e82736c/playlist.m3u8?k=...&t=...
→ 404（带 k/t）；裸地址 → 403
```

对照扫描（`tools/_litenews_check.js`，org 200–300，并发 6，同时取了 stream 再请求）：

| 结果 | 数量 | 例子 |
|---|---|---|
| 200 可播 | 34 | 221 即墨、257 平阴、259 周村、263 泰山、**295 崂山**、299 五莲 |
| 404 | 6 | **261 历城**、269、273 嘉祥、277 沾化、285 坊子、289 岚山 |
| 空 data | 59 | 多为偶数 org（无频道配置） |

所以：同一平台、同一出口、同一分钟，34 个区县台正常，历城 404 —— **是历城自己的流没了**。

再证：历城官方分享页 `https://iapp.ailicheng.cn/share/dHZsLTI2MS0x.html` 里 videojs 挂的地址**和 API 返回的是同一个 404 地址**，官方页自己也播不出来。

补测「目录是不是迁了」：把 hash 换成历城那个、目录分别试 261 / 97 / 221 / 295 —— 除原目录 404 外全是 403（签名绑定路径目录），无法靠改路径自救。

### 三、结论

- `/xha` 的 bug 已修，端点恢复可用；将来上游恢复，历城会自动能播（实时取流，不存死地址）
- 历城当前无源：litenews 侧地址 404 + 官方 H5 同地址同样 404
- 青岛崂山 403 消失，与 litenews 侧的 295 实测 200 一致，家宽出口属正常

### 四、产物

- `main.js` 已改并打包：`dist\win-unpacked\NetworkTV.exe` 2026-12-23 19:02:36，188,784,128 字节
- asar 校验：`play/tv/live?orgid=` 存在、`_orgid_=` 无、济南历城/搜索/NET_BASELINE_HOSTS 均在
- 新增 `tools/_litenews_check.js`（org 批量可播性对照）、`tools/_litenews_check.json`
---

## 历城 vs 平阴：同平台同接口对照（2026-12-23 家宽，决定性证据）

同一接口 `https://app.litenews.cn/v1/app/play/tv/live?orgid=<org>`，家宽（深圳移动 120.231.206.156）实测：

| 项目 | 历城 (org=261) | 平阴 (org=257) |
|---|---|---|
| 返回 name | 历城新闻综合 | 平阴综合频道 |
| stream 路径目录段 | **97**（不是自己的 org 号） | 257（等于自己的 org 号） |
| 条目 state 字段 | **缺失** | `state=1` |
| stream 直连 | **HTTP 404** | **HTTP 200**，389 B，含 `100ycdn.com` 分片 |
| 官方分享页挂的地址 | `iapp.ailicheng.cn/share/dHZsLTI2MS0x.html` 页面内**同一个 404 地址** | — |

结论：历城在轻快云平台侧处于**未开播状态**（无 `state=1`），stream 目录段仍是早期遗留的 97；官方自己的分享页挂的也是这个 404 地址，官方页面自身也播不出。

判定链：
1. `/xha` 端点 bug（`_orgid_` → `orgid`）已修，能正常取到 stream；所以不是我们的代码问题。
2. 取到的 stream 404；同接口同网络下平阴 200 —— 排除网络、排除签名、排除 UA/Referer。
3. 官方分享页同址 404 —— 排除"我们的取流姿势不对"。
4. `/xha` 端点保留：上游一旦恢复配置（补回 state + 正确目录段），历城会自动可播，无需再改代码。

## 济南市级台：三条链路全部实测被拒（2026-12-23 家宽）

前置对照（先证明我们的链路是好的）：CH 里济南区县台走同一个 KDS 主机 `121.199.48.54`，全部 200 ——
189645 长清 / 191804 济阳 / 90862 平阴 / 189247 商河 / 189202 章丘，host 均为 121.199.48.54，code 全 200。

失败的三个链路：

**链路 A：云图 → KDS → dspull（济南广电自建 CDN）**
- `/yt?id=90590` → `121.199.48.54/live1/sdjntv.m3u8?id=sdjnxw&...` → 302 →
  `https://dspull.ijntv.cn/ijnlive/1541.m3u8?hwSecret=<64hex>&hwTime=<8hex>` → **403**
- 90591(1607) / 90593(1615) 同样 403；90592 / 90594 在 KDS 一跳即返回 14 字节 `playUrl error!`。
- dspull 4 个节点逐个 `--resolve` 直连：120.233.179.170 / .172、120.241.34.25 / .26 **全部 403**。
- 变体全 403：http 降级(301→403)、带 ijntv Referer、`index.m3u8`、只留 hwTime、无签名裸路径。
- 保持 hwSecret 改 hwTime（+0/+600/+3600/+86400）：全 403 —— 说明 hwSecret 与 hwTime 绑定，无法自行续签。
- dspull 无 AAAA 记录。

**链路 B：官网 CDN `quehuamvc.ijntv.cn`**
- 签名算法已复现：`tk = md5("24cf03ec5ba91ad4954b6b69d8cba3f5" + 秒级时间戳)`、`t` 同值。
- 裸地址 / 带签名 / 全套浏览器头 + `--http1.1` / 加 Origin+Referer+sec-fetch 系列：**全部 418**（华为云 WAF「疑似攻击」）。
- 12 个节点（120.232.238.50/.55/.57/.62/.63/.65/.67/.71/.72/.75/.78/.79）逐个 `--resolve`：**全部 418**。
- 根路径 502；同 IP 段的接口域名 `quehuamtydazzle.ijntv.cn` 根路径 200 —— 不是整段网络不通。
- `quehuamvc` **有 AAAA 记录**（2409:8c54:1005:700::36~::50，中国移动 IPv6 段）；本机家宽**无全局 IPv6**（`ipv6.baidu.com` 返回 000，Get-NetIPAddress 无全局 v6 地址），无法走 IPv6 验证。

**链路 C：官方移动端 H5（真浏览器）**
- 用 electron webview（Chrome 内核）真浏览器打开 `https://m.ijntv.cn/#/pages/live/tvLive`，开启 CDP Network 抓包。
- H5 自己请求 `https://quehuamvc.ijntv.cn/loopvideo/03905444d565e82c4eda566afa18608e.m3u8?tk=...&t=...`，
  结果 `net::ERR_FAILED`，**连续重试 4 次全部失败**。
- 即：济南广电自己的官方 H5 直播页，在这条网络上自己也播不出来。这不是我们取流姿势的问题。

**KDS 第二套后端配置（新发现，未打通）**
- `http://tvnow-pic.xiaoyouzb.net/00000091host/2.json` 返回：
  `{"key1":"live","key2":"live","num1":"1","num2":"2","host":"38.75.136.137:82","app":"org.jykds.tvlive","version":"2.2.6","mac":"fu:ck:92:92:ff:ck","ev":"20250805"}`
- `38.75.136.137:82` TCP 端口可达，但 HTTP 请求（/、/live/sdjntv.m3u8、/live1/...）全部超时 000，签名算法未知，暂未突破。

**当前结论（有实测支撑）**：济南市级 5 个台（新闻综合/都市/文旅体育/生活/少儿）的可播源，在 ijntv 自家体系（dspull、quehuamvc）内对非山东本地网络一律拒绝，且其官方 H5 自身在该网络下 ERR_FAILED。唯一尚未验证的可能通道是 `quehuamvc` 的 IPv6（2409:8c54 移动段）——需要本机具备全局 IPv6 才能测。

按用户规则：**不把当下播不出的台写进 CH**，济南市级台暂不入库；历城条目保留（`/xha` 已修复，上游恢复即自动可播）。

本轮新增脚本：`tools/_grab_h5.js`（早期版本，/json/new 不可用）、`tools/_grab2.js`（抓 REQ/API）、`tools/_grab3.js`（取 m3u8 响应体）、`tools/_grab4.js`（抓 loadingFailed 原因，最终定位 ERR_FAILED 用的是这个）。
---

## 平阴实机播放验证（2026-12-23 19:21）

平阴早已在 CH：`济南平阴 -> http://127.0.0.1:8321/yt?id=90862`（云图，host 121.199.48.54）。
CDP 实机 `node tools\_cdp_play.js 济南平阴 14 9222` 结果：**起播 5s，播放 9/14s，卡顿 1，黑屏 0，源#1，错误 0，通过 1/1**。
截图 `tools\_ui_pingyin.png`（顶栏 nowchip 显示「济南平阴 1920×1080」+ 红点，搜索「济南」命中 9 个频道）。
注意：`_cdp_play.js` 要用全名「济南平阴」，只传「平阴」会报"找不到频道"。

## 历城第二轮挖源：6 条路实测（2026-12-23 19:2x）

背景：`iapp.ailicheng.cn` 被报"访问不通"，实际情况是**站点通、流不通**。

1. `https://iapp.ailicheng.cn/` → **200**（0 字节）、`/share/dHZsLTI2MS0x.html` → **200 / 7567 B**。站点正常。
   页面里唯一的视频地址就是 `alivealone302.litenews.cn/97/59b8.../playlist.m3u8` → 404。
   `www.ailicheng.cn`、`ailicheng.cn` → **无 DNS 记录**。
2. **换 CDN 域名**（同 path 同 k/t）：`alivealone302.litenews.cn` 404、`tstreamlive302.iqilu.com` 403、`streamlive302.iqilu.com` 403、`jsylivealone302.iqilu.com` 000。
   对照：平阴同操作 `alivealone302` 200、换 `tstreamlive302` 403 —— 说明签名 `k` 绑定域名+目录，换域名必 403，此路不通。
3. **iqilu 签名通道**（`/iqilu?c=<cid>&s=<slug>`，走 feiying pulse+exchange）：`c=261` → `{"code":0,"errmsg":"decrypt body fail!"}`；
   对照 `c=24584` 正常解出 `tstreamlive302.iqilu.com/291/...`。即 iqilu/飞鹰侧**没有 261 这个频道**。
4. 抽样扫 cid（24560/24570/24575/24608/24611/24614/24700/24800/24900/25000）：全部 decrypt fail，无命中。
5. `v.iqilu.com/live/licheng/`、`v.iqilu.com/licheng/` → **301 → www.iqilu.com/html/404/index404.shtml**，iqilu 无历城直播页。
6. **目录串号发现（关键）**：`?orgid=97` 返回的是「**商河综合频道**」，`state=1`，stream 目录段是 **261**；
   而 `?orgid=261` 返回「历城新闻综合」，stream 目录段是 **97**。
   → 历城与商河的 CDN 目录配置在平台侧是**错位/互换**的：历城被指向目录 97，而目录 97 下那个 hash 早已不存在（404）；
   商河指向目录 261 且 state=1，实测可播。这解释了为什么"同平台其它济南台都好、只有历城坏"。
7. feiying 的 `/api/v1/channel/list`、`/live/list`、`/organization/list` → `{"code":2,"data":"Need Login"}`，需要 App 登录态才能列台。

**结论**：历城在轻快云是"有记录、无流"的僵尸条目，且与商河目录错位；官方分享页、官方 App 站点挂的都是同一个 404。iqilu 侧无此频道。
唯一未探的方向：历城融媒 App（包名 `com.iqilu.app261`，iqilu 出品）的 App 内登录接口。

新增脚本：`tools\_shot2.js`（CDP 截图存任意路径）、`tools\_jl_ex.js`（feiying pulse+exchange 原始响应打印）。
## 服务端 bug 修复：ERR_HTTP_HEADERS_SENT（2026-12-23 19:33）

startup.log 里 2026-12-21 两次 [FATAL] uncaughtException: ERR_HTTP_HEADERS_SENT，
堆栈 ServerResponse.writeHead ← serveYtId 的 next() ← _ytProbe 的 error 回调。

根因两层：
1. _ytProbe 里 rq.on('timeout') 与 rq.on('error') 会各自回调，重试链被重复触发，next() 被多次调用；
2. serveYtId 的 next() 本身没有重入保护。

修法：
- _ytProbe 加 settled 闸门（fin / retry 互斥），rq.destroy() 后再 retry，http.get 外包 try/catch；
- serveYtId.next 加 sent 标记，flv 分支与成功分支写头前先置 sent；
- handleRequest 入口加统一 res 守卫：二次 writeHead 只记日志（[http] 忽略二次 writeHead）、end 失败不抛、挂 res.on('error')；
- server.on('clientError') 兜底，畸形请求只回 400 不影响进程。

验证（19:30 起 dev 实测）：6 个端点回归全正常（平阴/长清 302、历城 502、济南市级 302、iqilu 302），
40 次混合请求 40/40 正常响应，8321 存活，startup.log 无新 uncaughtException。
打包 19:33:14 完成，asar 内已确认含 res.__guarded / settled / clientError。
## 判定标准（唯一口径，2026-12-23 20:20 起强制执行）

`tools/_judge.js` 是唯一判定工具。标准：
入口 → 跟随全部 3xx → 校验 #EXTM3U → 取首个分片 → **分片最终 200 才算可播**。
302 是 /yt 跳 /proxy 的内部中转，一律不作为结论；本地包装层的 502 也不算上游状态。

用法：`node tools\_judge.js '<json数组>'`，输出写入 `tools/_judge_out.json`。

2026-12-23 20:10 复检济南 15 条结果：
- 可播（分片 200）：长清 189645、济阳 191804、济阳影视 191805、平阴 90862、商河 189247、商河影视 189248、章丘 189202、章丘二套 189203、齐鲁 iqilu 24584
- 历城 xha 261：上游 404
- 济南新闻综合 90590 / 都市 90591 / 生活 90593：dspull 403
- 济南影视 90592 / 少儿 90594：KDS 一跳返回 playUrl error

## 济南市级台第三轮挖源（2026-12-23 20:20，全部实测）

1. 山东移动 IPTV 单播（ucdn.sd.chinamobile.com:8089，来自 sumingyd 源表）：
   济南综合 00004000、济南新闻 00000061/00000312、济南生活 00000063、济南体育文旅 00000064、
   济南少儿 00000067、济南教育 00000069、济南鲁中 00000244 —— TCP 8089 **全部不可达**（39.134.144.6 / 39.135.159.114 均 False）。
2. 山东电信 IPTV 单播（150.138.8.143:80）：00000061/62/63/64/69/312 —— TCP 80 **不可达**。
3. 公开聚合源镜像（jsdelivr / ghproxy.net / ghfast / gitmirror / fanmingming 官方 CDN）：本网络全部 000 或 404，取不到表。
4. iptv-org cn.m3u：只有山东省级 8 个，无济南市级。
5. 齐鲁网 v.iqilu.com/live/：页面只有 /live/sdtv/ 一个入口，无地市台。
6. 济南广电官方移动 H5（m.ijntv.cn/#/pages/live/tvLive）真浏览器实测：
   - 页面与 toc 接口 200，取流地址为 quehuamvc.ijntv.cn/loopvideo/0390....m3u8?tk=..&t=..
   - 页面自身 fetch 被 CORS 拦（缺 ACAO），注入 ACAO 后请求真实发出，**WAF 返回 418**
   - 换 iPhone Safari UA + 全套 sec-fetch 头重测：**仍 418**
   - 页面 UI 显示「网络错误 请试试刷新」，video readyState=0
   → 结论：quehuamvc 按 IP/地域拒绝，非 CORS、非 UA、非指纹问题；官方自己的 H5 在深圳也播不出。
7. 央视频 TV 页：SPA 空壳 9341 字节，SSR 无频道数据；接口为 player-api.yangshipin.cn/v1/player/get_live_info，
   需频道 pid，未发现「济南」相关条目。

**当前结论**：济南市级 5 个台（新闻综合/都市/文旅体育/生活/少儿）在深圳出口无可用链路；
所有官方源（dspull / quehuamvc / 山东移动电信 IPTV）均为地域限制。需山东出口或本地网络。

脚本：`tools/_h5test.js`（原始 H5）、`_h5test2.js`（注入 ACAO）、`_h5test3.js`（iPhone UA）、`_ysp.js`（央视频接口抓包）、
`tools/_judge.js`、`tools/_sd_mobile.m3u` / `_sd_telecom.m3u` / `_sd_unicom.m3u` / `_sd_gitee.txt`（山东运营商源表存档）。
## 河南地市台按名挖掘（2026-12-23 20:45，郑州/开封/商丘为重点）

突破点：云图有 `get_channel_id_by_name`，之前只按省列表扫，漏了按地名查。
正确签名：`sign = md5('fungolive' + 秒级nwtime)`，参数 `uid=&s_ver=1.1.5&nwtime=&sign=`（写成 `time=` 会回 sign check error）。

按名查到 27 个河南地市台 tvId（已存 `tools/_hn_city_ids.json`）：
郑州新闻综合 191240 / 郑州都市 191436 / 开封新闻综合 189053 / 商丘新闻综合 189521 /
洛阳新闻综合 91956 / 新乡新闻综合 110026 / 许昌综合 189448 / 许昌公共 189450 / 周口新闻综合 189487 /
周口经济生活 189488 / 信阳综合 189584 / 信阳公共 189585 / 信阳影视 189587 / 驻马店新闻综合 110237 /
平顶山新闻综合 191435 / 平顶山公共 110251 / 安阳新闻综合 90946 / 安阳公共 110451 / 焦作教育 191362 /
濮阳新闻综合 91961 / 三门峡新闻综合 189534 / 三门峡公共 189535 / 漯河新闻综合 189052 / 漯河公共 191158 /
漯河都市 191159 / 漯河民生 191165 / 漯河影视 191160

29 个源全量探测结果：**仅 1 个返回 HLS（漯河公共 pili 云），其分片 404**，其余为 404 / 403 / 端口不可达。
- 郑州新闻综合：`v.91kds.com/b7/hoge.m3u8?ip=hazztv&id=10` → KDS 签后 `playUrl error!`（后端未接）
- 郑州都市：`php.52sf.ga/jmstvhg.php?id=hazzds`（DNS/443 不可达）、`218.29.90.216:280`（端口 False）
- 开封新闻综合：`tvpull.dxhmt.cn:9081/tv/10200-2.m3u8` → 404（未推流）
- 商丘新闻综合：`p6.vzan.com`（80/443 均不可达）、91kds `vzan.m3u8?id=hasqtv1` → error
- 洛阳：migucloud 80 端口通但 HTTP 000；周口：125.44.139.18:8081 / 117.159.72.12:8081 端口 False；驻马店 tvlive.zmdtvw.cn:80 False
- 许昌：wse.s23.net:1939 / wms.rongmeiti.cc:1934 不可达，222.89.181.40:1935 False
- 平顶山：live.muzhifm.com auth_key 已过期 403；新乡 player2.juyun.tv 404

结论：河南地市台在云图有完整条目，但源全部托管在地方台自建/大象融媒/91kds/vzan/juyun/migu，
深圳出口要么端口不可达、要么上游未推流、要么签名过期。**未向 CH 添加任何台**（不写播不出的凑数）。
待有河南出口时，用 `_hn_city_ids.json` 里的 tvId 批量接入即可。
## 河南地市台挖源 第三轮：官方站 + 大象融媒公网域名（2026-12-23 22:10）

### 本轮新增入库（3 台，均实机通过）
| 频道 | 地址 | 探测结论 |
|---|---|---|
| 商丘新闻综合 | `https://sqtvstation.cn/wp-content/get_sqtv_live.php?action=play` → 302 → `p2hs.vzan.com/slowlive/<id>/live.m3u8` | 分片 200（315KB），实机起播 2s、0 卡顿 |
| 商丘文体科教 | `https://p2.vzan.com/slowlive/616515129359369331/live.m3u8?zbid=187521&tpid=1380517636` | 分片 200，实机起播 2s、0 卡顿，画面确认 SQTV 文体科教 1280×720 |
| 安阳新闻综合 | `http://zhpull.dxhmt.cn/anyang/7e3b40563af54e2f9f48e2c67c5d9fab/playlist.m3u8` | 分片 200，实机起播 2s、0 卡顿 |

### 代码改动
- `main.js` 新增 `isSqLive(u)`（匹配 `get_sqtv_live.php`）：入口是 php、302 后才是 m3u8 且每次续签，必须走播放列表分支；同步在「分片缓存分支」排除。备份 `main.js.bak_sqtv`。
- 商丘新闻综合的 302 目标每次都变（`tpid` 续签），**不能写死 CDN 地址**，必须让播放端每次走 php 入口。

### 复核（同族对照，证明本网络对这两个域名完全可达）
- 焦作新闻综合 `zhpull.dxhmt.cn/jiaozuo/b75a92.../playlist.m3u8` → OK（CH 原有）
- 焦作公共 `.../jiaozuo/29b65b.../playlist.m3u8` → OK（CH 原有）
- 焦作睛彩 `c5eb91...`、焦作教育 `9c1043...` → 404（聚合表过期，不是网络问题）
- 安阳文旅（CH 原有 `anyang/24edb371...`）→ OK

### 郑州：仍无解（四条路实测）
1. `live.zzbrtv.cn`（询价函披露的官方源站）：DNS 42.236.120.16，80/443 TCP 均通、TLS 握手完成（schannel renegotiate 成功），但 HTTP GET 无任何响应（curl 56/000）——源站只对特定 Host/路径应答，无路径字典无法下探。
2. 河南移动 IPTV 公网 CDN `iptv.cdn.ha.chinamobile.com`（郑州新闻综合 3221226949、商都 3221226955、文体旅游 3221226996、影视戏曲 3221227000）：DNS 得 39.135.168.14 / 111.7.129.7，两 IP `--resolve` 直连全部超时 —— 该 CDN 按省份限制，深圳出口不可达（与山东 8089 同类问题）。
3. 官网 `www.zzradio.cn` 只有新闻与广播在线收听，无电视直播入口。
4. 云图按名（tvId 191240）此前已证 KDS `playUrl error`。

### 开封：仍无解（两条路实测）
1. 官网播放页 `/info/94x` → iframe `admin.kftv.net.cn/broadcastCms?id=<id>` → Vue SPA，`config.js` 的 API base 指向 **内网** `admin.zsvideo-data.com:8085`，公网 000；Electron 真浏览器加载该页 148 个请求中**零 API 响应、零 m3u8**，属架构上依赖内网后台。
2. `live.dxhmt.cn:9081` / `tvpull.dxhmt.cn:9081`（10200-2 开封新闻综合等）端口超时；`kaifeng.dxhmt.cn` 已无 DNS 解析（webview 聚合表里的 `shiroVideo` 链接失效）。
- 开封各频道 broadcast id：新闻综合 4576506160452924712、文旅 1373356224162401385、兰考 5571954366091329284、杞县 2301532441185742097、通许 8878719773779641196。

### 方法论增量（可复用到其他省）
- **地市台"官方站自带播放接口"优先**：商丘 `sqtvstation.cn` 这类自建站把播放地址做成 `get_xxx_live.php?action=play` 302 续签，公网完全可达，是最优路径。判别特征：页面 JS 里出现 `action=play` + `hls.loadSource`。
- **大象融媒 `zhpull.dxhmt.cn` 是公网域名**（无端口、80 直连），路径 `<城市拼音>/<32位hash>/playlist.m3u8`；`rtmp://zhpull.dxhmt.cn/...` 去掉 rtmp 换成 http + `/playlist.m3u8` 即可（安阳新闻综合就是这样还原的）。hash 无法爆破，只能从公告/聚合表取。
- 运营商 IPTV 单播 CDN（`*.ha.chinamobile.com`、山东 `:8089`）跨省一律不可达，不要再花轮次。

### 打包
2026-12-23 22:11:30，`dist\win-unpacked\resources\app.asar` 12,112,539B，asar 内校验到 `商丘新闻综合/商丘文体科教/安阳新闻综合/isSqLive×3/res.__guarded`。
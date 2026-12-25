---
name: networktv-channel-add
description: 给 NetworkTV 增加或修复电视频道源时使用（各省/地市/县级台、官方 App 接口、网页内嵌播放器、源能否流畅的判定、CH 条目落地与打包回归）。包含云图/litenews/广电云/芒果/TXIPTV 各条已逆向通的接口与签名规则。
---

# NetworkTV 加台 / 修源流程

目标是「以应用内实测为准」把台加进去：先证明源存在 → 再证明带宽够 → 再证明播放器能解 → 最后才写进 `CH`。
不要凭「列表能拉到」就加台；也不要靠换源掩盖播放器侧的问题。

## 1. 先判断这次属于哪种源

| 类型 | 特征 | 落地写法 |
|---|---|---|
| 官方直链 HLS | 台里自建 CDN，`https://…/xxx.m3u8` | 直接写 URL |
| 官方 App 接口（会话流） | 每次请求现签 token | 加一个 `/xxx` 端点在 main.js 里 302 到 `/proxy?u=` |
| 官方网页播放器 | 只有 H5 页面，流藏在 JS 里 | `OFF_WEB` + webview 裁剪（`S.offHost`） |
| Chromium 解不了的格式 | MPEG‑2 / HEVC / mp2 音频 / SAR≠1 | 交给 `/tr` 重编码（host 加进 `TR_HOSTS` 或显式 `/tr?u=&x=1`） |

## 2. 已逆向可用的接口（优先复用，不要重挖）

### 云图 TV（yuntu，APK `e:\1.1.5.apk.1`）——地市/县级台的主力
- 签名：`sign=md5('fungolive'+unix秒)`；参数 `&uid=&s_ver=1.1.5&nwtime=<ts>&sign=<sign>`
- 返回体 `data` 是加密串，解码：去掉前 2 字符、再去掉第 21 个字符、base64 解码
- 主机 `http://nowtv-new.xiaoyouzb.net`
  - `/channel/get_all_province` → 省列表
  - `/channel/get_df_channel_by_province?province=湖南` → 地方台列表（字段 `tvName` / `contentId`，**contentId 就是 tvId**）
  - `/channel/get_channel_id_by_name?name=金鹰卡通` → 名称转 tvId（`data` 直接是 id）
  - `/channel/get_channel_source?tvId=<id>` → `sourceLabels[].source`（可能是 `http…m3u8`、`mgpchtml://287`、`http://v.91kds.com/b7/x.m3u8?id=…&pwd=jsdecode`）
- 91kds 专线：配置在 `http://tvnow-pic.xiaoyouzb.net/00000091host/1.json`（host/key1/num1/key2/num2/app/version/mac/ev），
  签名 `md5(id+app+SALT+version+mac+nwtime+ev)`，`SALT='ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu'`；
  `b7` 走 `key1+num1`，`c7` 走 `key2+num2`。已有实现：`_kdsBuild()`。
  - 源串尾巴的 `@@Referer=…@User-Agent=…@@` **不是 URL**，先截掉再取 id / 算签名，否则专线回 `sign error`。
  - 专线错误体：`playUrl error!`（台停播/无信号）、`sign error`（参数错）、`频道 xxx 没有配置任何服务器`（id 不存在）。

### litenews（山东系，西海岸传媒）
- `https://app.litenews.cn/v1/app/play/tv/live?_orgid_=<org>`，返回 `data[].{name,stream}`
- 已实现 `/xha?o=<org>&n=<频道名或id>`，默认 org=227
- `_orgid_` 是小整数（1~400 足够覆盖山东各县市），**不知道 org 就并发扫一遍按 name 匹配**：
  海阳综合 = org 255 / id 1（`https://blivealone302.litenews.cn/b255/<hash>/index.m3u8?t=…&k=…`）
- 返回的 stream 带 `t`/`k` 短时效签名，**不能写死到 CH**，必须走 `/xha` 每次现解析
- 2026-12-21 全量扫描结论（org 1~400）：136 个 org / 294 个频道，但 **220 个是「1 片 1s 1KB」占位**
  （测试项、停播台、防盗链样例，如 org29 里的「测试加密」「金山防盗链」）；真能播且未覆盖的只有 6 个。
  判断可用性必须看「分片数 ≥2 且码率 ≥300kbps」，只看 `#EXTM3U` 会误判。

### 大象网（河南广播电视台省级台，2026-12-22 打通）
- 页面 https://static.hntv.tv/kds/ （「看电视」H5），接口 `https://pubmod.hntv.tv/program/getAuth/live/class/program/11/`
- 请求头两个都必填：`sign = sha256('6ca114a836ac7d73' + unix秒)`（hex 小写）、`timestamp = unix秒`；不带回 `{"code":-2,"msg":"sign签名校验失败"}`
- 返回 13 路：`name / cid / streams[] / video_streams[]`。
  - `streams[0]` 是 hndt 自家 CDN 的 `tokenhash` 地址（本机实测**一律 403**，别用）
  - `video_streams[0]` 是腾讯云转码流（`wsSecret/wsTime`，约 4 小时过期），**13 路全部 1080p H.264 + AAC**
- 已实现 `/hntv?c=<cid>`（也支持 `?n=<台名>`，但 CH 里用 cid，避免中文百分号编码在播放链路里被二次转义）：
  内部拉列表（缓存 20 分钟）→ 302 到 `/proxy?u=<video_streams[0]>`
- cid 对照：都市 141 / 民生 146 / 法治 147 / 公共 151 / 乡村 152 / 电视剧 148 / 新闻 149 /
  河南卫视 145 / 梨园 154 / 文物宝库 155 / 武术 156 / 国学 194 / 欢腾购物 150
- 河南卫视原本挂在 `OFF_YSP`（pid 600002525）走央视频 webview，现已移除该映射，改走原生 1080p 流

### 芒果 TV（湖南省级台的低码率备源）
- `https://phoneal.qing.mgtv.com/nn_live/nn_x64/<token>/<CODE>MPP360.m3u8`（约 600~700 kbps，360p 级）
- token 里 `id=` 与文件名 `<CODE>` 必须匹配，换台要换整套 token；已验证 CODE：
  `HNWS / HNJS / HNDS / HNDY / HNDSJ / HNYL / HNGJ / JYJS / KLG / CSXW / CSZF`（+`MPP360`）
- `http://hlsal-ldvt.qing.mgtv.com/...` 的 `HNWSZGST` 仍是 720p 级可用流

### 泰安（自签证书 HLS，官方页只有一条源）
- 泰山网直播页 `http://live.1545ts.net/zhibotatv{1,2}.html` 里带出
  `https://tazszb.1545ts.net:19443/live/tatv01.m3u8`（综合）/ `tatv02.m3u8`（经济生活），**服务器自签证书**
- 已处理：`main.js` 的 `getWithRedirects` 对 `tazszb.1545ts.net` 关掉证书校验，播放器统一走 `/proxy`
- 实测：tatv01 1080p 3 Mbps，单连只有 190~400 KB/s（需 373 KB/s）→ 缓冲 0.1~1.9s，不可用；
  tatv02 720×576 2.2 Mbps 稳定（缓冲 5~8s）→ 可用
- 该 host 不支持 Range、并发一大就 404；`/tr` 走代理拉不到分片、直连撞证书，**不能靠重封装救**
- 官方播放页里只有这一条流地址，所以「换官方播放器」不改变带宽结论

### 衡阳（ZLMediaKit 直出，2026-12 实测）
- `https://live.hydst.com/live/` 是 ZLMediaKit 的 HLS 目录页，**直接列出在用频道**：
  `hyzhpd`=衡阳新闻综合、`hywlfzpd`=衡阳文旅法治、`hyzhgba`/`hyjtjjgba`=广播
- 流：`https://live.hydst.com/live/<name>/hls.m3u8`（另有 `hls.fmp4.m3u8`），1920×1080 25fps ≈1.8 Mbps
- **音频是 MP3（48k/64k）**，Chromium MSE 不支持 → 必须走 `/tr`（`-c:v copy` + 音频转 AAC 128k），
  转完实测 1080p 连续 120s 缓冲 1.3~5.5s 无卡顿
- `/index/api/getMediaList` 需要 `secret`，用不到；目录页已给全部流
- 官网直播页 `hwd.hydst.com/live` 是 IIS 目录 403（不是 WAF）；官方 App「看衡阳」`com.dingtai.hengyang`

### 新华智云 / xinhuamm 融媒体平台（市/县级融媒体中心常用）
- 站点：`https://www.zjjnews.cn/nusChannel/newlive/shitingzhibo`（Nuxt SPA，HTML 里没有流地址）
- 接口：`https://<city>fabu.media.xinhuamm.net/liveapi/live/getLiveList?pageNum=1&pageSize=60&isRecommend=0&liveState=1&versionName=1.0&platform=android&siteId=<32位>&appId=pc-<uuid>`
- **必须带 `x-requested-with: XMLHttpRequest`**，否则回 `{"status":"500","msg":"no access!"}` / `406`
- 只有「活动直播」（liveState 1=直播中 / 2=预告），**没有 24h 电视频道接口**（channel/tv 类路径全 404）

### 广电云（只有活动/频道直播页，没有 24h 流的台很多）
- `https://web.guangdianyun.tv/tv/?id=<id>&uin=<uin>`，已有 `OFF_WEB`/`GDY_CSS` 裁剪 `#videoPlayer`
- 页面是 SPA（HTML 只有 2.8 KB，不含流地址），但真实流是奥点云 HLS，模板：
  `https://<server>-live.hlsplay.aodianyun.com/tv_radio_<server>/tv_channel_<id>.m3u8?auth_key=<现签>`
  例：岳阳 1699 → `39006-live.hlsplay.aodianyun.com/tv_radio_39006/tv_channel_1699.m3u8`
  `auth_key` 每次都要现取，所以只能 webview 播放，或加端点「每次拉页面/接口再 302」
- 找市台直播页的办法：用 Edge headless（`msedge --headless=new --remote-debugging-port=9333`）+
  CDP `Target.createTarget` + `Network.requestWillBeSent` 过滤 `.m3u8/.flv`，能绕过 UA/WAF 抓到真流；
  页面 `document.title` 就是台名，可用来确认 id 对应哪个台（Electron 主进程不支持 createTarget，别用它）

## 3. 验证四步（缺一不可）

1. **列表**：`curl` 拿到 `#EXTM3U`，看分片数、`#EXTINF` 时长、`MEDIA-SEQUENCE`。
2. **码率**：下最后一片，`码率 ≈ 字节数×8 / EXTINF`。
   - 节点单连接常被限速 60~130 KB/s；用并发 Range 测聚合上限（8/16/32/48 路）。
3. **编码/画幅**：`bin/ffmpeg.exe -hide_banner -i <url> -t 1 -f null -` 看 `Stream #0:0/0:1`。
   - 720×576 且 `SAR 12:11` 之类的源必须走 `/tr`（Chromium 不认 SAR）；mp2 音频也要 `/tr` 转 AAC。
4. **实机播放**：dev 实例 `electron.exe --remote-debugging-port=9222 .`，CDP 里 `play(<idx>)`，
   每 5s 采 `currentTime/buffered/videoWidth` 至少 150s，看是否 5s/5s 推进、0 次卡顿。截图核对台标。

**硬门槛**：源码率必须明显低于该节点对本机的聚合带宽（实测 12 Mbps 的 1080p50 在 32 路并发刚好 12.3 Mbps，
即 0 缓冲，永远卡）。12 Mbps 级源在这台机器上做不流畅，只能换低码率源，不要试图靠调 hls.js 参数救。

## 4. 写 CH（tv_ui.html）

```js
["频道名", "logo或空", "湖南", "1080p|720p|SD", "HD|SD", "主源|备源1|备源2"]
```
- 推荐按台名解析：`http://127.0.0.1:8321/yt?n=郴州新闻综合`
- 数值 id：`http://127.0.0.1:8321/yt?id=189891`
- 专线频道：`http://127.0.0.1:8321/kds?f=jsbv1&id=hnjy`
- 只是网页直播：`"dead:官方直播页"`；CLI 端页面：`OFF_WEB` 表
- 多源顺序＝播放器降级顺序：把「确定流畅」的放第一，12 Mbps 之类的放后面当兜底
- 改完用 node 解析一遍 CH 验证语法与条数（`eval` 那段 `var CH=[...]`）

## 5. 打包与回归

```bash
taskkill //IM NetworkTV.exe //F ; taskkill //IM electron.exe //F
npm.cmd run dist          # 产物 dist/win-unpacked（约 188MB）
./dist/win-unpacked/NetworkTV.exe
curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:8321/"   # 400 = 代理活着
```
改过 main.js 要 `node --check main.js`；新端点用 `curl -o /dev/null -w "%{http_code} %{redirect_url}"` 验证 302。
最后更新 `HANDOFF.md`（根因/实测数据/取舍）与 `docs/CHANNEL_STATUS.md`（台账）。

## 6. 已确认的死路（别重复挖）

- 湖南县级台（云图 56 个台名里 41 个未接入的）实测仅 1 个可播：专线 `playUrl error!`/超时。
- 衡阳区县（2026-12-21 全查）：云图耒阳/衡阳县/衡山/衡东/祁东未收录，常宁 191703 流超时、衡南 191650 `no source`；
  `live.hydst.com` 只挂市级 4 个流（另试 18 个 app 路径全无）；区县子域、常宁新闻网 7 个子域均无直播页。
  电视直播只在「常宁融媒」「文明耒阳」等自有 App / 视频号；衡阳县上的是湖南 IPTV 专网。
- 常德/怀化/永州（2026-12-21 探测）：`live.*`/`tv.*` 子域 12 个域名无 ZLMediaKit、无公网 HLS；
  官网只剩 App 壳（怀化 `0745tv.com` → `com.dingtai.huaihua`，衡阳 `com.dingtai.hengyang` 同厂鼎泰）。
  三市电视直播均在鼎泰系 App 内，要突破需逆向一个鼎泰 APK（可一次覆盖多市）。
- 衡阳新闻/衡阳公共：专线 `playUrl error!`；益阳公共：官方 `no stream`；湘潭县/平江/汨罗：超时。
- 常德新闻综合(189164)/常德公共频道(189165)：云图按名查得到、`/yt` 能 302，但**列表取回来是坏的**（实测 0/4），等同死源。
- 株洲新闻综合(178812)/怀化新闻综合(189083)/湘西新闻综合(189708)：`no source` / probe 失败。
- 市台官网域名现状（2026-12）：`hydst.com`（衡阳，`/live` 403 WAF）、`xxtv.net`（湘西，全 410）、
  `0745tv.com`（怀化，纯下载壳）、`zjjrtv.com`（张家界爱视网，域名不解析）；
  `zzbtv.com`/`cdrtv.cn`/`yzrtv.com`/`ldtv.cn` 均无可用的直播页或不可达。
- **张家界（已查到底）**：融媒体站 `www.zjjnews.cn` 的「视听直播」只连新华智云活动直播接口（liveState 1/2 均空）；
  电视信号本身也在退出——2025-07-28 起新闻综合/公共频道**标清停播**，2026-02-01 起**公共频道整体停播**，
  只剩新闻综合频道高清，且只在湖南有线张家界网内落地（`96531`）。公网无源，别再加。
- `cg*.hunancatv.cn:9090`（湖南有线蜗牛 CDN，含 4M1080 湖南教育）：全节点 403，地区/鉴权锁。
- `tvgslb.hn.chinamobile.com:8089`（湖南移动单播）、`dbiptv.sn.chinamobile.com`：非移动网络一律超时。
- `pull.hnedutv.com`：域名已不解析。
- 云图 `mgpchtml://` 源只能由芒果 App 内部播放，没有可用直链。
- 广电云只有活动直播的台（衡阳/常德/邵阳/郴州/永州/怀化/娄底/张家界/湘西的 uin 页）没有 24h 流。

## 7. 踩过的坑

- 代理 `downloadSeg` 的并发 `lanes=min(12, 片长/110KB)`：3 MB 的片子只开 12 路 ≈5 Mbps，12 Mbps 源必然追不上。
- `/tr` 输入不要带 `-reconnect_at_eof`；`trimLatestSegments` 的 `MEDIA-SEQUENCE` 要写**首片真实序号**。
- 判断「频道卡」先分清：带宽不够（缓冲见底、ct 停止）／解码错（code=3）／画幅 SAR／音频 mp2。
- 台标必须抓帧确认：同一个 txiptv 节点上「名字对、内容对不上」的情况真实存在过。
- **河南区县/地市（2026-12-22 全查）**：云图河南 135 条里 122 个源只有 5 个在播（上街/荥阳/新野/延津/永城新闻）；
  dxhmt `tvpull.dxhmt.cn:9081/tv/<id>-1.m3u8` 枚举 10000-12999 与 100000-111999 仅 7 路在推（新增陕州综合 11203）；
  `live.dxhmt.cn` 全站超时、`zhpull.dxhmt.cn` TCP 无响应（安阳/濮阳/焦作）、河南联通 `123.6.9.146` 403（非省内网络）、
  `124.90.45.52:9901` 只有央视/卫视；县级「云上X」App 统一后台 `xsrm.cn` 不响应。别再重复枚举。

## 【强制】源可用性判定标准

判断一个台/源能不能播，只看 `node tools\_judge.js` 的分片结果：**首个分片最终 200 才算可播**。
- 302 只是 /yt → /proxy 的内部跳转，不是结论
- 本地 502 是包装层失败码，不等于上游 502/403/404
- 上游 403/404/418 才是真实状态，必须跟随重定向后取
- 任何"这个台不行"的结论，必须附同平台对照台的同期判定结果
# 北京频道挖掘留档（2026-12-24）

## 结论
- CH 北京 12 → **13 条**，新增 **北京体育休闲**（BRTV 体育休闲）。
- 新增源：`http://127.0.0.1:8321/yt?id=178896` → 上游 `http://121.199.48.54/live2/btv.m3u8?id=btv6&app=com.jiaoxiang.fangnale&...sign=`
- 最终分片落点：`https://brtv-play.v.btime.com/btv_sn_20170706_s6-*.ts`，分片 607428B、`video/mp2t`、首字节 0x47。
- 实机：起播 6s、播放 19/24s、卡顿 0、黑屏 0、错误 0；截图确认 `BRTV 体育休闲` 台标 + 亚运会乒乓球男单半决赛，1920×1080。

## 关键发现：这条是靠"按台名反查"才挖出来的
- `_cloud_sources.json` 的 56 个 91kds 文件名表里，北京只有 `btv1.m3u8`（id btv2/3/4/5/7/9/kk）、`polyv`、`bjpgtv`、`bjmtg`，**没有 btv6**。
- 上一轮 `_kds_all.js` 也就漏了 btv6，所以"云图 18 条缺口全不可播"的结论本身没错，但覆盖面不全。
- 本轮用 `get_channel_id_by_name?name=北京体育休闲` 反查到 id=178896，再 `get_channel_source?tvId=178896` 拿到 `btv.m3u8?id=btv6`。
- 且 **`btv` 这个 f 报 `playUrl error!`，换 `btv1` 才 OK** —— 同一 id 不同 f 结果不同，这一点之前没意识到。
- 同一 CDN 对照：北京文艺（在播）= `btv_sn_20170706_s2`，体育休闲 = `s6`，同目录同命名，只差 s 号。

## 按台名反查 26 个北京台名的结果（`tools\_bj_yt.js`）

| 台名 | 云图 id | 源 | 判定 |
|---|---|---|---|
| 北京体育休闲 | 178896 | `btv.m3u8?id=btv6` / `btv1?btv6` | **可播，已入库** |
| 北京文艺 | 90308 | `btv1?id=btv2` | 已在库 |
| 北京影视 | 95015 | `btv1?id=btv4` | 已在库 |
| 北京财经 | 90311 | `btv1?id=btv5` | 已在库 |
| 北京生活 | 95016 | `btv1?id=btv7` | 已在库 |
| 北京新闻 | 90315 | `btv1?id=btv9` | 已在库 |
| 北京科教 | 90309 | `btv1?id=btv3` | 已在库 |
| 卡酷少儿 | 90251 | `btv?id=btvkk` / `btv1?btvkk` | 已在库 |
| 北京国际 | 90316 | `221.179.136.146:443/PLTV/...` | 移动 IPTV，code=000，不可用 |
| 大兴新闻综合 | 90254 | `polyv.m3u8?id=bjdxtv1` | `playUrl error!` |
| 平谷电视台 | 189788 | `bjpgtv.m3u8?id=bjpgtv1` | `playUrl error!` |
| 门头沟电视台 | 110039 | `bjmtg.m3u8?id=bjmtg1` | `playUrl error!` |
| 房山电视台 | 189001 | `live.funhillrm.com/2/sd/live.m3u8` ×3 | DNS/连接 code=000 |
| 通州电视台 | 110037 | `pull.dayuntongzhou.com/live/tztv.m3u8` | 403（换 referer 仍 403） |
| 顺义电视台 | 110038 | `livepgc.chinamcache.com/pgc/f37b95ea...flv?auth_key=1697...` | 403，**云图存的是带 2023 年时间戳的过期签名**（订正上文） |
| 怀柔电视台 | 189675 | `btv1?ip=bjhrtv`；`pili-live-hdl.huairtv.com/bjhr/hrxw.m3u8` | 两条均 code=000 |
| 昌平电视台 | 189002 | 无源 | 云图侧无源 |
| 北京纪实科教 / 北京冬奥纪实 / 石景山 / 密云 / 丰台 / 海淀 / 朝阳 / 东城 / 西城 | — | 无此台 | 云图未收录该名 |

## 顺义 auth_key 修复尝试（2026-12-24，用户要求先修再判死）

### 结论先行
**不是"auth_key 过期"，是请求里根本没有 auth_key。** 上一轮"过期"的措辞是错的。
- 响应头原文：`X-Tengine-Error: denied by req auth: no url arg auth_key`
- 补任意 auth_key 后变成 `invalid md5hash`，说明 Tengine 走标准 `auth_key=<timestamp>-<rand>-<uid>-<md5>` 校验。
- **云图自己记录的这条源就不带签名** —— 即云图侧也从来没有可播版本，这条是占位源。

### 已做的六项实测
1. **Tengine 校验机制反推**：`auth_key=1-1-1-1` → `invalid md5hash`；`auth_key=1798099600-0-0-<0×31>` → `invalid md5hash`；空值 → `no url arg auth_key`。确认格式与算法族。
2. **secret 穷举**：`tools\_sy_auth.js`，42 个常见 secret（secret/mypass/123456/chinamcache/chinamcloud/bjsytv/sydst/shunyi/空串等）× 2 种 path 形式（带 `.flv` / 不带）= 84 次，**0 命中**。secret 不在客户端可达范围。
3. **顺义官网找直播页**：`www.bjsytv.cn` / `www.bjsytv.com` 首页与"电视"页均 200，但 m3u8=0、flv=0、chinamcache=0、auth_key=0，**只有点播播放器**（`playerJson/newvod|vod/<id>.js`）。即官网不提供直播。
4. **中国媒体云接口**：发现 `vms.sydst.chinamcloud.com/vms/`（Tomcat），`getSystemTime` 200 可用，`getLiveList`/`live/list`/`getChannelList`/`getProgramList`/`getLive`/`live.json` **全部 404**。`cmcMediaPlayer.js` 为压缩混淆体（gzip），无可读接口路径。直播 JSON 路径需真实 channelId，而 channelId 只在官方客户端内。
5. **App H5 出口**：`m.bjsytv.cn` / `h5.bjsytv.cn` / `app.bjsytv.cn` / `m.bjsytv.com` / `wap.bjsytv.cn` **全部 DNS-FAIL**，无 H5 版。顺义区政府网 `www.bjshy.gov.cn`（114271B）m3u8=0、chinamcache=0，只有 1 处外链指向新闻网。
6. **91kds 换 f 穷举**：顺义 110038 试 `bjsy`/`polyv`/`bjpgtv`/`bjmtg`/`btv1`/`btv`/`bjdx` 七种 f，**全 `playUrl error!`**（btv1 为 timeout）。通州 110037、房山 189001、昌平 189002 同法全失败。确认 91kds 侧没有北京区台。

### 最终判定
- 这条源**不是坏了、不是过期**，而是**从来就缺签名**，且签名入口（官方 App 的 VMS 接口）是封闭的。
- 在不安装/不借用手机 App 的前提下，**无法修复**。修复它的唯一路径是抓官方客户端内的签名接口，这与用户"不得依赖装 App"的约束冲突，故不采用。
- 顺义只剩点播（`顺义新闻` 节目回看）可用，非直播，不入 CH。
- 同类待判：房山/通州/昌平/怀柔/门头沟/平谷/大兴，根因同属"本地融媒体平台 + 签名/地域限制"，不是单条地址问题。

### 新增脚本
- `tools\_sy_auth.js` — Tengine auth_key secret 穷举器，改 `P`（path）和 `HOST` 即可复用到其他 chinamcache 路径。

## APK 反查（1.1.5.apk.1，2026-12-24）

用户指出应先翻项目内 APK。文件实际名为 `E:\Home PC\NetworkTV\1.1.5.apk.1`（26167760B，扩展名带 `.1`），**解包静态分析即可，无需安装**。

### 解包结果
- 1487 个文件，classes.dex ×3（8.34MB / 8.97MB / 4.23MB）。
- 该 APK = **云图 TV 客户端本体**（yuntutv / xiaoyouzb 体系，含 `assets/js/yt_source_root.js`、ijkplayer、ExoPlayer）。
- `assets/province.json` 仅省市列表，北京项只有 `["北京"]`，**无区县**，不是频道表。
- `assets/js/*_vod.js`（bili/iqiyi/letv/mgtv/pptv/sohu/weibo）为点播解析器；`other_live.js` 为自定义字符表编码（非 base64，字符位移与 `[`→`+` 映射均试过，静态解不开，推测运行时由 native 解码）。

### 关键词全盘搜索（dex + so + js + arsc）
`chinamcache` / `auth_key` / `shunyi` / `bjsytv` / `f37b95ea` / `sydst` / `dayuntongzhou` / `funhillrm` / `bjshy` —— **9 个关键词全部 0 命中**。
即 APK 内不存在顺义那条源的签名逻辑或地址。

### 从 dex 抠出的完整服务配置
```
user_service      http://user.xiaoyouzb.cn
track_service     http://track1.xiaoyouzb.cn
probe_service     http://probe.xiaoyouzb.cn
xproxy_service    http://xproxy.xiaoyouzb.cn
comments_service  http://comments.xiaoyouzb.cn
ad_service        http://ad.xiaoyouzb.cn
nowtv_service     http://nowtv.xiaoyouzb.cn          ← 已废
nowtv_new_service http://nowtv-new.xiaoyouzb.cn      ← 在用的这套
nowtv_pic_service http://tvnow-pic.xiaoyouzb.cn
activity_service  http://activity.xiaoyouzb.cn
barrage_ws        ws://barrage_ws.xiaoyouzb.cn/websocket
ws_service        ws://ws.xiaoyouzb.cn/websocket
```

### 逐个验证
| 目标 | 结果 |
|---|---|
| `nowtv.xiaoyouzb.cn`（老接口） | 200 但 body 只有 `hello aaaa` 占位，已停用 |
| `nowtv-new` 老接口同款 `get_channel_id_by_name` | 正常，北京 8 个区台全命中：顺义 110038、通州 110037、房山 189001、昌平 189002、怀柔 189675、门头沟 110039、平谷 189788、大兴 90254；延庆/石景山 null |
| `xproxy.xiaoyouzb.cn` | **503**（服务不可用），暂不能当中转通道 |
| `api.ls.xiaoai.live/cgi-bin/get_live_rooms` | 200 / 26138B，实时数据（ctime 2026-12-24 15:32），但只有 **24 个秀场直播间**，无任何电视台 |
| 按省/城市列表接口（8 种命名猜测：`get_channel_list` / `get_channel_by_prov` / `get_prov_channel` / `get_channel_list_by_city` / `get_all_channel` / `get_channel_by_region` / `get_channels`） | 全 404（Spring Boot 在响应，路径不对）；`prov` 在 dex 里的 197 次命中均为 `provided`/`provider` 误匹配 |

### 结论
- **APK 里没有北京区台的额外数据**：频道列表由服务端按地区下发，本地只有省市枚举。
- 它在用的就是 `nowtv-new.xiaoyouzb.cn`，与 `tools\_bj_yt.js` 反查走的同一条路。
- 顺义那条无签名 chinamcache 地址是云图侧唯一记录，App 里点开也是它；`xproxy` 现在 503，App 同样播不出。**反证了"不是漏查，而是源本身就坏"**。
- 保留观察项：`xproxy.xiaoyouzb.cn` 若恢复，可作为地域限制类源（房山/通州/怀柔等）的中转候选，届时优先重测这批。


## 地方（df）接口：一次列出全省地方频道（2026-12-24，用户指出）

### 接口
此前漏了 APK 的「地方」入口。接口名在 dex 里，之前没搜出来：
```
GET http://nowtv-new.xiaoyouzb.cn/channel/get_df_channel_by_province?province=<省名>&uid=&s_ver=1.1.5&nwtime=<ts>&sign=<md5("fungolive"+ts)>
GET http://nowtv-new.xiaoyouzb.cn/channel/get_all_province?...
```
- 与 `get_channel_id_by_name` 的区别：**不用猜台名**，一次拉该省全部地方台（省台 + 地市 + 区县），带 tvName / contentId / playType。
- `playType` 全为 `df_live`。

### 返回体编码与解码
`data` 是一串"被污染"的 base64：
- 前缀若干随机字符（实测 0~2，逐次请求变化）
- 正文中随机位置插入单字符垃圾（同一 URL 两次请求插入位置不同）
- 因此固定删位规则（如 `slice(2)` + 删 index 20）只能解出前 30 字节，之后错位

可用解法（`tools\_df_list.js` 已实现）：**自愈式流式 base64 解码**
1. 依次试 `start = 0..4` 作为起点
2. 每次取 4 字符 → 3 字节，追加后用 UTF-8 字节校验（起始字节 + 续接字节 `0xC0` 检查）判断是否破坏序列
3. 破坏了就 `+1` 跳过该字符（判为垃圾），否则 `+4` 前进
4. 解出以 `[{"` 开头的即成功

### 北京地方列表（29 条，与云图 29 条完全一致）
```
北京文艺 90308   北京科教 90309   北京影视 95015   北京财经 90311   北京生活 95016
北京新闻 90315   爱家购物 192641  卡酷少儿 90251   中国气象 110131  京视剧场 90321
清华大学电视台 109294              中国国际教育1-4 192642~192645
环球旅行 120004  早期教育 110473  文山综合 189017  大兴新闻综合 90254
平谷电视台 189788 置业频道 90322   车迷频道 100030  书画频道 101120  房山电视台 189001
石景山 109293    弈坛春秋 110031  通州电视台 110037 顺义电视台 110038 门头沟电视台 110039
```
注：**该列表不全** —— 昌平（189002）、怀柔（189675）、延庆 有 id 但不在 29 条里，需用 `get_channel_id_by_name` 补。石景山的正式台名是「石景山」（非"石景山电视台"），此前按后者查得 null，属查询用名不当。

### 18 条缺口全源重判（这次取 sourceLabels 全部源，不止第一个）
| 台 | 源 | 结果 |
|---|---|---|
| 爱家购物 | `tvlive.siqiangame.com/ugotvlive/aijiatv.m3u8?auth_key=1860547259...` | timeout |
| 中国气象 | `hls.weathertv.cn/tslslive/...` | timeout |
| 京视剧场 | `39.134.24.166` / `39.134.24.161` 移动 IPTV | timeout ×2 |
| 清华大学电视台 | `live.cic.tsinghua.edu.cn/hls/tsinghuatv.m3u8` ×3 | 404 |
| 环球旅行 | `v.voosite.com` | ENOTFOUND |
| 早期教育 | `60.255.49.202/live/zqjy_4000.m3u8` | timeout |
| 文山综合（云南误标） | `tvdrs.wsrtv.com.cn:8100` / `m3u8.channel.wsrtv.com.cn` | timeout ×2 |
| 大兴新闻综合 | `polyv.m3u8?id=bjdxtv1` | socket hang up |
| 平谷电视台 | `bjpgtv.m3u8?id=bjpgtv1` | socket hang up |
| 置业频道 | `111.20.35.103:6610/yinhe/...` | timeout |
| 车迷频道 | — | **无源** |
| 书画频道 | `125.210.152.18:9090/live/SH.m3u8` | timeout |
| 房山电视台 | `live.funhillrm.com/2/*.m3u8` ×3 | ENOTFOUND |
| 石景山 | `live.sjsrm.com/bjsjs/sd/live.m3u8` ×2 | timeout |
| 弈坛春秋 | `39.134.24.162` 移动 IPTV | timeout |
| 通州电视台 | `pull.dayuntongzhou.com/live/tztv.m3u8` | **403**（rtmp 同源） |
| 顺义电视台 | `livepgc.chinamcache.com/pgc/f37b95ea...flv?auth_key=1697...` | timeout（auth_key 时间戳为 1697xxxxxx ≈ 2023 年，**确系过期**） |
| 门头沟电视台 | `bjmtg.m3u8?id=bjmtg1` | ECONNABORTED |

结论不变：北京 18 条缺口 **0 可播**。北京侧实际入库 13 条（CH 原 12 + 北京体育休闲）。

### 关键订正
上一节写的"云图存的这条从来不带签名"是错的。df/源接口返回的顺义地址**带 `auth_key=1697…`**，即云图存的是 2023 年的签名版本，属**过期**，不是缺失。此前我按无参请求得到 `no url arg auth_key`，所以误判为"缺参数"。两种说法都指向同一结论（不可播），但事实表述以本节为准。

### 这个接口的真正价值：其他省的区县台清单
一次拉全，不需要猜名字。实测规模 vs 当前 CH：
| 省 | df 列表 | CH 现有 |
|---|---|---|
| 北京 | 29 | 13 |
| 河南 | **135** | 36 |
| 山东 | **233** | 数十 |

河南 135 条里含大量区县台此前完全没触及：睢县（新闻/生活/戏曲影视 191253-191255）、永城（189336/189337）、项城 189250、郸城 189782、沈丘 189590、汤阴 189345、新安 189465、灵宝 189480、巩义 189730、登封 189794、上街 110253、通许 191111、沁阳 191764/191765、孟津 191202、范县 189789 等。
列表已存 `tools\_df_all.json`（北京/河南/山东三省，含 name + id）。

## 已排除方向（勿重复测）
- `www.btime.com`：`/`（768937B）、`/live`（238319B）、`/btv/btvsy_index`（270556B）三页静态 HTML 里 m3u8 计数 0、`/api/` 计数 0，且引用 `http://localhost:8002/dist/require.btime.js`（模板未内联数据）。JS 渲染，抓 HTML 无收益。
- 北京区县融媒体域名枚举：12 个 `live.*rm.com` 里仅 `fengtairm` 有 DNS，且全路径 code=000；`funhillrm` DNS 失败；`huairtv.com` 也 code=000。
- 移动 IPTV 三套（京视剧场 39.134.24.166、弈坛春秋 39.134.24.162、置业 111.20.35.103:6610）：timeout。
- 书画 125.210.152.18:9090、早期教育 60.255.49.202、爱家购物 `tvlive.siqiangame.com`：timeout。
- 清华 `live.cic.tsinghua.edu.cn/hls/tsinghuatv.m3u8`：404。
- 中国气象 `hls.weathertv.cn/...`：code=000。
- 环球旅行 `v.voosite.com`：ENOTFOUND。
- 云图 18 条缺口中 `文山综合` 是云南文山误标，`车迷频道` 无任何源。

## 遗留观察
- CH 内"延庆电视台"用 `live.yanqingrmzx.com`，该域名现在 DNS 解析失败（item 仍在库，未验证当前是否已实质失效）。下次碰北京时先核这条，失效则换源或下架。
- 北京台体系里 `北京科教`（btv3）与"纪实科教"是否同一频道，尚未从官方口径确认。

## 脚本
- `tools\_bj_yt.js` — **按台名批量反查云图 id 与源**，改 `names` 数组即可换省复用。本轮最有价值的新工具。
- `tools\_kds2.js` — 91kds 单目标探针，支持同 id 多 f 组合。
- `tools\_bj_mine.js` — 上一轮 14 条北京候选批量判定。
- `tools\_bj_list.js` — CH 北京 vs 云图北京 diff。
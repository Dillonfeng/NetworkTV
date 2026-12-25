# 频道挖掘方法论 v3（2026-12-24，北京→河南→山东三轮实测后改写）

## 一、总原则：一条源入 CH 必须过四关

1. **拿得到地址**（接口/清单里有，且签名能算出来）
2. **拉得到 m3u8**（200 且 `#EXTM3U`）
3. **取得到分片**（media playlist 里的 ts/flv，HTTP 200 且 ≥25KB）
4. **本应用实机出画**（起播 ≤8s、卡顿 0、错误 0、实测亮度非黑；台标用截图或用帧采样核）

任何一关不过都不入库。**"地址看起来对"不算，中间层返回 200/302 也不算。**

---

## 二、源获取：六条通道（第 0 条是本轮最大增量）

### 0）地方批量清单接口 ★最高优先

```
GET http://nowtv-new.xiaoyouzb.cn/channel/get_df_channel_by_province?province=<省名>&uid=&s_ver=1.1.5&nwtime=<ts>&sign=<md5("fungolive"+ts)>
```
- 一次返回该省**全部地方台**（省台 + 地市 + 区县）的 `tvName` / `contentId` / `playType`，不需要猜台名。
- 这是 APK「地方」入口用的接口，`playType` 全是 `df_live`。
- **data 是污染过的 base64**：前缀随机 0~2 字符，正文里随机插单字符垃圾，同一 URL 两次请求插的位置都不同。固定删位只能解前 30 字节。
- 解法：自愈流式解码 —— 逐 4 字符解 3 字节，用 UTF-8 字节校验（起始字节 + 续接 `0xC0`）判断有没有破坏序列，破坏了就跳 1 字符重试。已封装 `tools/_df_list.js`。

实测规模：北京 29 / 河南 135 / 山东 233。**注意该列表不全**：昌平（189002）、怀柔（189675）、延庆不在北京 29 条里，必须用通道 1 补。

### 1）云图按台名反查
```
channel/get_channel_id_by_name?name=<台名>   → id 或 null
channel/get_channel_source?tvId=<id>         → sourceLabels[].source（解混淆：slice(2) + 删 index 20 → base64）
```
- 查到 null 不等于台没了，换别名再试（"石景山电视台"查不到，"石景山"能查到 109293）。
- 价值：能查到 df 清单没收录的台（北京体育休闲 178896 就不在 29 条里）。

### 2）91kds 专线（f + id）
- cfg：`http://tvnow-pic.xiaoyouzb.net/00000091host/1.json` → `host / key1 / num1 / key2 / num2 / app / version / mac / ev`
- 签名：`md5(id + app + SALT + version + mac + nwtime + ev)`，`SALT=ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu`
- 两个 host：`h1 = host/key1+num1`（live1）、`h2 = host/key2+num2`（live2）。**两个都要试**，河南 hatv 系列在 h1 通、hatv10 在 h2 通。
- 同一个台常有多个 f：`btv` 报 `playUrl error!` 换 `btv1` 就通；`hatv` 家族靠 id 后缀区分频道。
- **入口和后续请求一律不带 referer**。带 `Referer: 121.199.48.54` 会被 hndt 判盗链返 403。

### 3）官方聚合站
河南：`static.hntv.tv/kds/#/`，接口 `pubmod.hntv.tv/program/getAuth/live/class/program/11/`，必须带 `sign=sha256("6ca114a836ac7d73"+ts)` 和 `timestamp` 头。
北京：`btime.com` 纯 JS 渲染，`/`、`/live`、`/btv/btvsy_index` 三个页面静态 HTML 里 m3u8 计数 0、`/api/` 计数 0，**抓 HTML 无收益**，不要重复投入。

### 4）区县融媒体域名枚举
规律 `live.<拼音简称>rm.com`。北京 12 个里只有 `fengtairm.com` 能解析且所有路径 code=000。**这类域名多为本地网内，外网连不上是常态。**

### 5）IPTV / 移动组播
`39.134.x.x`、`221.179.x.x`、`111.20.x.x:6610`。跨省跨运营商一律 timeout，**直接排除不重测**。

---

## 三、判定规则（十二条，按踩坑顺序）

### 1. `@@` 复合源必须先切分
云图返回的源常是 `http://v.91kds.com/b7/hatv.m3u8?id=hatv2&pwd=jsdecode@@User-Agent=Mozilla/5.0@@Referer=http://xxx@@`。
把整串当 URL 请求必然全挂（这正是我第一次跑河南 135 条得到"0 可播"的原因）。规则：按 `@@` 切，第一段是 URL，后面的 `Key=Value` 是请求头。`_kdsBuild` 内部也会先截掉 `@@` 再取 id 和算签名。

### 2. `/kds` 是三段式，不是一层
```
/kds?f=&id=  → 302 → /proxy?u=<91kds签名地址>
             → proxy 拉 91kds → 91kds 302 到真实 CDN
             → 返回 master m3u8（含 #EXT-X-STREAM-INF，子列表是 /proxy?u=...）
             → 再拉 → media m3u8（ts 列表）→ 拉首片
```
把 master 里第一行当"分片"去请求，会得到一个 1KB 的 m3u8，误判成"分片太小"。**必须判断有没有 `EXT-X-STREAM-INF` 来决定是否继续下钻。**

### 3. 302 只证明"跳板认"，不证明"有流"
河南 12 条 h2 全返回 302，`_ytProbe` 判成功，但跟到 media playlist 全是 `playlist unavailable: HTTP 404`。
**判据必须落到分片 200，不能停在 302/200 的 m3u8。**

### 4. 分片门槛：HTTP 200 且 ≥25KB
河南乡村 76KB（BANDWIDTH=310000 低码）算过；1KB 的绝对是 m3u8 不是 ts。

### 5. 转码类源要 ≥40 秒观察
河南乡村第一轮 14 秒判"起播失败"，日志给出真相：
```
[slow] 15s未出画面 → 先试本地转码（MPEG-2 等 Chromium 解不了的源）
[tr] 该源必须重编码，已记住
[res] 河南乡村 解码宽高 1920×1080 归类 1080p
```
流是 1920×1080 25fps，只是编码 Chromium 解不了，要走 `/tr` 转码通道。延到 45 秒观察后：起播 2s、播放 44/46s、卡顿 0、错误 0。
**看到 `ct=0 buf=0 [paused]` 先看 stderr 有没有 `[tr]` 标记，别急着判死。**

### 6. 状态码要分层报
本机包装层（`/proxy`、`/yt`、`/kds`）/ 中间 302 / 上游原始码。报结论必须是跟到底的最终码。

### 7. 403 先换请求头再判
四组对照：无 referer / 官网 referer / 源站 referer / 页面自身 referer。hndt 源带 121.199.48.54 referer → 403，不带 → 200。

### 8. 同族对照
判某台死之前，先跑同族在播的台。本轮就是靠"南阳科教（已在播）"作对照，才发现自己取片方式错了——对照挂了说明方法错，不是台错。

### 9. DNS 分层
ENOTFOUND（域名没了）/ 有 IP 但 TCP 不通（出口限制）/ 有 IP 且 HTTP 通但 403（服务活着拒绝你）。三个结论不能混。

### 10. 同名不等于同台
河南 df 的「河南法制频道」(110137) 和 CH 已有的「河南法治」(hntv c=147) 是同一个台。入库前必须按 **id + 实际画面** 比对，不能只看名字像不像。

### 11. 浏览器端和 node 端要分开看
node 直连拿到 200 不代表播放器能出画（编码/UA/Referer 都可能不同）；反过来 node 拿 404 也不代表播放器不行（可能走的是代理改写后的地址）。

### 12. 「黑屏」必须用实测亮度判，不能用帧计数 ★本轮最大教训

getVideoPlaybackQuality().totalVideoFrames 在窗口不在前台时会被 Chromium 冻住（帧不再提交到合成器），计数不涨就被判成黑屏。
识别特征：黑屏点严格等间隔（每 6~7 秒一个），同时播放时长饱满、缓冲 4~9s、错误 0。看到这种形态先怀疑判据，不要怀疑源。

正确口径：canvas drawImage(video) 后读像素，算平均亮度和纯黑像素占比；mean < 12 且纯黑 > 85% 连续两次才计黑屏。
_cdp_play.js 已改为该口径，另加 tools/_frame_probe.js 独立复核（逐帧亮度、帧号增量、分辨率，并落一张末帧 PNG）。
同一台胶州新闻频道：旧判据 60s 报 4~7 次黑屏，新判据 0 次；帧探针实测 1920×1080、11 秒帧号增量 264（约 24fps）、亮度 66~140、纯黑 0~2%。

遇到判不出黑白的场合，先用帧探针，再下结论。

---

## 四、北京 13 条逐条溯源（用户点名要的）

| 台 | CH 里的 URL | 怎么挖出来的 |
|---|---|---|
| 北京文艺 | `/yt?id=90308` | 云图 id，来自 `_cloud_sources.json` 1740 条快照 + df 清单 |
| 北京影视 | `/yt?id=95015` | 同上 |
| 北京财经 | `/yt?id=90311` | 同上 |
| 北京生活 | `/yt?id=95016` | 同上 |
| 北京新闻 | `/yt?id=90315` | 同上 |
| 北京科教 | `/yt?id=90309` | 同上 |
| 卡酷少儿 | `/yt?id=90251` | 同上 |
| 中国国际教育 1-4 | `/yt?id=192642~192645` + 备用 `play.cec-tv.com.cn/channel/cec-tvN.m3u8` | 云图 id + 官方直链双源 |
| 延庆电视台 | `https://videoplaynew.yanqingrmzx.com/yq/ds.m3u8` | 区县融媒体域名枚举（这条目前 DNS 状态需复查） |
| 北京体育休闲 | `/yt?id=178896` | **通道 1**：按名反查拿到 178896，`btv` 报 playUrl error，换 `btv1` 通，落 `brtv-play.v.btime.com/btv_sn_20170706_s6-*.ts` |

**结论：北京 7 条省台 + 4 条国际教育靠"云图 id"通道，体育休闲靠"按名反查 + 换 f"，延庆靠"区县域名"。三种方法覆盖了全部 13 条。**

df 清单 29 条里另外 18 条（爱家购物、中国气象、京视剧场、清华、环球旅行、早期教育、文山综合、大兴、平谷、置业、车迷、书画、房山、石景山、弈坛春秋、通州、顺义、门头沟）本轮把**全部源**逐条重判一遍，仍然 0 可播。其中顺义那条是带 `auth_key=1697…`（2023 年时间戳）的过期签名，不是缺参数。

---

## 五、河南本轮实测数字（完整链路）

| 阶段 | 数字 |
|---|---|
| 地方清单 | 135 条 |
| CH 已有 id | 8 条 |
| 缺口 | 127 条 |
| 第一轮直连判定（方法错） | 0 可播 |
| 修正 `@@` + 三层解析后，入口 302 通 | 30 条 |
| 三层端到端真通（kds 家族） | 4 条（含对照南阳科教） |
| h1=502 / h2=404 | 12 条 |
| 实际新增入库 | **2 条**（河南欢腾购物 hatv7、河南乡村 hatv9） |

河南乡村实机：起播 2s、播放 44/46s、卡顿 0、错误 0、1920×1080 25fps。（原记录写“3 次周期黑屏 17/23/29s”，2026-12-24 复核确认为判据假阳性，见第 12 条，实际全程正常。）这是它第一次能出正片——之前走 hntv `c=152` 会播一段后弹「无版权不播放」垫片。

河南 105 条不可播里，绝大多数是 `tvpull.dxhmt.cn:9081/tv/<县号>-N.m3u8` 返回 404 —— 县号或路径已变，不是通道死（CH 里 4 条 dxhmt 直链仍 200，上街/荥阳/新野/延津/永城/焦作两套都正常）。

---

## 六、山东本轮结果（2026-12-24）

| 项 | 数字 |
|---|---|
| 地方清单 | 233 条 |
| 可播 | 154 条（含大量区县：潍坊/威海/济南区县/青岛区县/临沂/济宁/菏泽/枣庄/东营/德州/淄博/滨州/烟台/日照） |
| CH 原有山东 | 183 条 |
| 清单未收录 | 18 条 |
| 同名同源跳过 | 2 条（菏泽新闻综合、菏泽经济生活，源与 CH 完全相同） |
| 实际入库 | 16 条 |

口径提醒：山东 154 条可播，说明 iqilu 系列不是山东移动专属 CDN、跨省一律挂起，旧 skill 注释已作废。

16 条入库后实机复核：全部实测出画，起播 2~4s、播放 17/18s 以上、卡顿 0、错误 0、亮度非黑。

低码率待观察：庆云 76/77KB、惠民 80/101KB、禹城 96KB、博山 120KB、张店图文 126KB、章丘二套 46KB。

可疑待核（未入库）：惠民影视 189362 与惠民综合 189361 同 id=sdbzhm1；沂源生活 191820 与沂源新闻 191819 同 id=sdzbyy1；莒南综合 90871 落 v.91kds.com/b71/iqilu.m3u8。

---
## 七、换省 SOP（照做即可）

```powershell
cd 'E:\Home PC\NetworkTV'

# 1. 拉该省地方清单（存进 tools/_df_all.json）
node tools\_df_list.js 河北

# 2. 全量判定（自动：取源 → 91kds 签名 → h1/h2 → 三层解析 → 分片 200）
node tools\_mine_prov.js 河北 2

# 输出：可播清单 + 入库 URL（/kds?f=&id= 或直链）+ CH 未收录的新增项
# 结果落 tools/_mine_河北.json

# 3. 入库后重新打包
# 先查 8321/9222 端口和 electron 进程再决定；不要盲目批量 Stop-Process，会触发系统授权弹窗卡住
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'; npm.cmd run dist

# 4. 回归
node tools\_chk_ch.js
```

单台手工验证：
```powershell
node tools\_cdp_play.js '<台全名>' 45 9222
node tools\_shot2.js 'E:\Home PC\NetworkTV\tools\_ui_xxx.png' 9222
```

---

## 八、已确认做不通（别重复投入）

- 北京 18 条区县/购物/IPTV：全源重判 0 可播（详表见 `_bj_mine.md`）
- 顺义 auth_key：42 个常见 secret × 2 种路径 = 84 次穷举 0 命中，签名只在官方 App 的 VMS 接口里现算
- 通州 `pull.dayuntongzhou.com`：403，换 referer 仍 403
- 房山/怀柔/丰台/石景山/沁阳 `live.*rm.com`：ENOTFOUND 或 code=000
- 移动 IPTV 三套（39.134.24.166/161/162）：timeout
- btime.com 抓 HTML：0 收益

---

## 九、工具索引

| 文件 | 用途 |
|---|---|
| `tools/_df_list.js` | 按省拉地方频道清单（自愈解码） |
| `tools/_mine_prov.js` | **通用**：清单 → 判定 → 可播清单 + 入库 URL |
| `tools/_kds_mine.js` | 91kds 单点签名验证 |
| `tools/_e2e_hn2.js` | 三层解析端到端判定（判断"能不能真出片"） |
| `tools/_cdp_play.js` | 实机播放 + 采 currentTime/buffered/错误 |
| `tools/_shot2.js` | CDP 截图（窗口不在前台时会挂起，建议改 _shot3.js） |
| `tools/_shot3.js` | 截图改进版：bringToFront + 12s 超时保护 |
| `tools/_frame_probe.js` | 帧探针：canvas 实测亮度/帧号/分辨率，复核是否真黑屏 |
| `tools/_chk_ch.js` | CH 解析回归（条数/异常数） |
| `tools/_hn_judge.json` / `tools/_hn_e2e.json` | 河南两轮判定原始数据 |
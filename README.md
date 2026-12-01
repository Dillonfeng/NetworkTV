# tvsource — 免费直播电视源整理 + 测速工具

从 GitHub 开源 IPTV 数据源(默认 `iptv-org`)抓取中国电视频道,
自动合并去重、并发测速、按「可播 > 画质 > 速度」择优,
输出带备选源的精选 m3u 播放列表 + 文本报告。

## 环境

- Python 3.10+(本机 3.14 已验证)
- 依赖:`pip install httpx`

## 使用

```powershell
cd "c:\Home PC\NetworkTV"
$env:PYTHONIOENCODING = "utf-8"   # 中文输出更清爽

# 1. 只抓取并合并数据源
python -m tvsource.cli fetch

# 2. 测速(默认测全部 368 个频道;--limit 50 可先测 50 个看效果)
python -m tvsource.cli probe
python -m tvsource.cli probe --limit 50
python -m tvsource.cli probe --no-cache    # 忽略缓存强制重测

# 3. 基于测速缓存生成精选 m3u(不用重新测速,秒出)
#    默认会自动用 ffmpeg 实测分辨率修正画质标注(见下方"画质标注")
python -m tvsource.cli curate
python -m tvsource.cli curate --group General          # 只看"General"分组
python -m tvsource.cli curate --allow-unprobed         # 保留未测/挂掉的频道
python -m tvsource.cli curate --no-verify              # 跳过实测,直接用码率推断画质
python -m tvsource.cli curate --out out\仅高清.m3u

# 4. 一步到位:抓取 + 测速 + 精选
python -m tvsource.cli all

# 5. 画质实测(需要 ffmpeg):对可用源实际解码 6 秒,
#    按真实分辨率/编码修正画质标注并写缓存。curate 会自动调用本步,
#    单独运行可只看实测结果(不改精选)。
winget install --id Gyan.FFmpeg -e     # 只需装一次
python -m tvsource.cli verify

# 6. 监控 / 路况摄像头(需要 ffmpeg):从 Argus 全球摄像头库抓 live HLS 流,
#    实测筛选后生成 监控.m3u。注意:该库中国(CN)摄像头为 0,
#    华语区仅澳门;默认抓 澳门/韩国/英国/印尼/美国/日本。
python -m tvsource.cli cameras
python -m tvsource.cli cameras --country MO,KR --per 20   # 指定国家 + 每国条数
python -m tvsource.cli cameras --out out\仅澳门.m3u

# 7. 国内城市监控 / 城市直播固定机位(需要 ffmpeg):从城市媒体站的"城市直播"
#    专题页提取固定机位流(如青岛台五四广场/奥帆中心/快速路等), 实测后生成 国内监控.m3u。
#    国内没有统一摄像头数据库, 源散在各城市站, 想加新城市在 cncams.SOURCES 里追加即可。
python -m tvsource.cli cncams
python -m tvsource.cli cncams --no-verify    # 跳过实测, 直接输出全部候选源
```

## 画质标注(以 ffmpeg 实测为准)

码率推断画质不可靠:HLS 有 overhead,>25Mbps 的流实测多为 1080p 而非 4K。
因此 `curate` / `all` 会先用 ffmpeg 对"可用"源实际解码 6 秒,拿到**真实分辨率**,
并据此标注,区分两种情况:

- **实测出画面** → 标注真实分辨率,如 `Hebei TV 4K 3840x2160`(最可信)。
- **未实测**(DRM/超时/未跑过)→ 标注 `未验证`,如 `QTV-4 4K 未验证`
  (说明这是码率推断值,不能当作真 4K)。

实测结果缓存在 `data\verify_cache.json`,重跑 `curate` 只对新增源补测,秒出。

> 实测结论示例:之前码率推断 28 个"4K",实测只有 2 个真 4K(河北/湖南 3840x2160),
> 其余 QTV/CND 等高分流实测多为 1080p,已如实标注"未验证"。

## 输出

| 文件 | 说明 |
|---|---|
| `data\*.m3u` | 抓取的原始播放列表 |
| `data\probe_cache.json` | 测速缓存(24h TTL,重跑免重复测速) |
| `data\verify_cache.json` | ffmpeg 实测画质缓存(真实分辨率/编码/帧率) |
| `out\精选.m3u` | 精选播放列表:每频道最优源 + 1 个备选,含实测画质/分辨率/速度标注 |
| `out\精选.report.txt` | 按分组的完整报告(可用/不可用、速度、备选源数) |
| `out\decode_test.json` | ffmpeg 真实解码结果(实际分辨率/编码/帧率) |
| `out\监控.m3u` | 监控/路况摄像头(来自 Argus,实测可播,按国家分组) |
| `out\国内监控.m3u` | 国内城市监控/城市直播固定机位(当前青岛台,实测可播,按城市分组) |
| `data\argus\*.json` | Argus 全球摄像头库缓存(core + detail) |

## 数据源

`config.json` 的 `sources` 数组可增删数据源(任意 m3u URL):

- 当前默认:`iptv-org` 中国频道(带分组/台标版 + 原始多源版)、海外华语台
  (`languages/zho.m3u`:凤凰卫视/NTD/港台/新马/CCTV-4 美洲欧洲 等)
- 想加更多源(如 Guovin/iptv-api 生成的测速源、mytv-android 官网抓取源),
  往数组里加 `{"id","name","url","headers"}` 即可,合并去重会自动处理。

> 说明:iptv-org 是纯**电视**项目,没有"电台(radio)"分类;其 `auto` 是汽车/摩托
> 节目、`outdoor` 是农业/动物频道,**都不是**监控/路况摄像头。

监控/路况摄像头由两个独立子命令提供:

- **`cameras`(海外)**:数据源为 [Argus](https://github.com/GoSlowPoke168/Argus)
  全球摄像头库(215k+ 摄像头)。该库中**中国(CN)摄像头为 0**,华语区仅澳门;
  默认抓澳门/韩国/英国/印尼/美国/日本,并用 ffmpeg 实测只保留真正能出画面的流。
  想扩展其它地区,用 `cameras --country XX,YY` 即可。
- **`cncams`(国内)**:国内没有统一摄像头数据库,固定机位流散落在各城市媒体站的
  "城市直播 / 监控"专题页里(流地址嵌在页面 `videoUrl` 字段)。当前收录
  **青岛网络广播电视台**城市直播(五四广场 / 奥帆中心 / 市南快速路 / 胶宁高架等,
  7×24 稳定,720p),ffmpeg 实测后写入 `out\国内监控.m3u`。想加其它城市,
  在 `tvsource/cncams.py` 的 `SOURCES` 里追加对应"城市直播"页 URL 即可。

> 关于"直播中国"(livechina.cctv.com,实景中国城市地标机位)与**央视频**:
> 实测其流走 CNTV 动态签名 / App 加密通道,纯 HTTP 抓不到 m3u8,故未收录。

## 测速参数(config.json → probe)

- `concurrency`:并发数(默认 8)
- `max_bandwidth_bps`:master 流选路时的码率上限(默认 20Mbps,避免测到用不上的 4K)
- `min_speed_mbps`:低于该速度判为不可用(默认 0.8)
- 测速逻辑:拉 master → 选最优 variant → 拉 media playlist → 下载首个分段
  约 5 秒估算实际码率;非 HLS 的直接流按下载速率判断。

## 下一步(App 形态)

精选 m3u 可直接导入 VLC / IPTV 播放器验证。验证通过后,按之前定的路线:
Windows 端 Electron + hls.js 做桌面 App,再移植到 Reno 14 的 APK(支持投屏)。

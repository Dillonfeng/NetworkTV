"""国内城市监控 / 城市直播摄像头源: 从各城市媒体站(青岛台等)抓取固定机位直播流,
ffmpeg 实测筛选, 生成 m3u。

与 Argus(cameras.py)不同: 国内没有统一摄像头数据库, 源散落在各城市媒体站的
"城市直播 / 监控"专题页里, 流地址嵌在页面 HTML 的 videoUrl 字段中(每页一个机位)。

当前来源(可扩展 SOURCES):
- 青岛网络广播电视台 城市直播: 五四广场 / 奥帆中心 / 市南快速路 / 胶宁高架等固定机位,
  7x24 稳定直播, 720p h264 (video10.qtv.com.cn/<机位>/manifest.m3u8)。

"直播中国"(livechina.cctv.com, 实景中国城市地标机位)与央视频走 CNTV 动态签名 /
App 加密通道, 纯 HTTP 拿不到流, 故未收录。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import httpx

from .verify import verify_urls

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "cncams"
GROUP = "城市监控"

_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
       "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")
_HEADERS = {"User-Agent": _UA, "Accept-Language": "zh-CN,zh;q=0.9"}
_VIDEO_URL_RE = re.compile(r"videoUrl\s*[:=]\s*[\"']([^\"']+\.m3u8[^\"']*)[\"']", re.I)
_STREAM_RE = re.compile(r"(https?://[^\s\"'<>\\]+?\.(?:m3u8|flv)(?:\?[^\s\"'<>\\]*)?)", re.I)
_TITLE_RE = re.compile(r"<title>([^<]+)</title>", re.I)


@dataclass
class _Source:
    """一个城市媒体站的监控页集合。"""
    city: str            # 城市名(分组用)
    note: str            # 来源说明(写进 m3u 注释)
    pages: list[str]     # 每个机位一个页面 URL


# 来源列表, 想加其它城市照此格式追加即可。
SOURCES: list[_Source] = [
    _Source(
        city="青岛",
        note="青岛网络广播电视台 城市直播 (video10.qtv.com.cn)",
        pages=[
            "http://www.qtv.com.cn/live/system/2017/04/28/014282221.shtml",  # 五四广场
            "http://www.qtv.com.cn/live/system/2017/04/28/014282223.shtml",  # 奥帆中心
            "http://www.qtv.com.cn/live/system/2017/04/29/014283895.shtml",  # 市南 胶宁高架银川西路
            "http://www.qtv.com.cn/live/system/2017/04/29/014283886.shtml",  # 市南 快速路大润发南京路
            "http://www.qtv.com.cn/live/system/2017/04/29/014283894.shtml",  # 市南 胶宁高架福州路口
        ],
    ),
]


def _clean_title(raw: str, city: str) -> str:
    """去掉标题里的站点后缀, 保留机位名。"""
    t = raw.strip()
    for suf in ("-直播-青岛网络广播电视台", "-直播", "直播", "青岛网络广播电视台"):
        t = t.replace(suf, "")
    t = re.sub(r"[\s\-|｜_]+", "", t)
    return t or city


def fetch_cameras(sources: list[_Source] | None = None) -> list[dict]:
    """抓取各来源页, 提取 (city, name, url, note)。不实测, 返回全部候选。"""
    sources = sources or SOURCES
    out: list[dict] = []
    seen: set[str] = set()
    for src in sources:
        for page in src.pages:
            try:
                r = httpx.get(page, headers=_HEADERS, timeout=25, follow_redirects=True)
                text = r.content.decode("utf-8", "ignore")
            except Exception as e:  # noqa: BLE001
                print(f"  [国内] 抓取失败 {page}: {e}")
                continue
            urls = _VIDEO_URL_RE.findall(text) or _STREAM_RE.findall(text)
            if not urls:
                print(f"  [国内] 无流 {page}")
                continue
            mt = _TITLE_RE.search(text)
            title = _clean_title(mt.group(1), src.city) if mt else src.city
            for u in urls:
                if u in seen:
                    continue
                seen.add(u)
                out.append({
                    "city": src.city,
                    "name": f"{title}",
                    "url": u,
                    "note": src.note,
                    "page": page,
                })
    return out


def build_cncams_m3u(
    sources: list[_Source] | None = None,
    verify: bool = True,
) -> tuple[str, list[dict]]:
    """抓取 + (可选)ffmpeg 实测, 返回 (m3u 文本, 明细)。默认只保留实测出画面的源。"""
    cams = fetch_cameras(sources)
    print(f"== 国内城市监控/直播: 抓到 {len(cams)} 条候选 ==")
    if not cams:
        return "#EXTM3U\r\n", []

    results: dict[str, dict] = {}
    if verify:
        urls = [c["url"] for c in cams]
        print(f"  ffmpeg 实测筛选 (拉流 6s, 并发 6) ...")
        results = verify_urls(urls, concurrency=6)

    lines = ["#EXTM3U"]
    lines.append("# 国内城市监控 / 城市直播固定机位 (ffmpeg 实测可播)")
    for src in (sources or SOURCES):
        lines.append(f"# 来源: {src.note}")
    detail: list[dict] = []
    for c in cams:
        r = results.get(c["url"], {})
        detail.append({**c, **r})
        if verify and not r.get("ok"):
            continue
        group = f"{GROUP}-{c['city']}"
        res = f"{r.get('width')}x{r.get('height')}" if r.get("ok") else ""
        name = f"{c['name']} {res}" if res else c["name"]
        lines.append(f'#EXTINF:-1 group-title="{group}",{name}')
        lines.append(c["url"])

    text = "\r\n".join(lines) + "\r\n"
    ok = sum(1 for d in detail if d.get("ok")) if verify else len(detail)
    print(f"  可播 {ok}/{len(detail)} 条")
    return text, detail

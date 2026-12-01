"""全球监控 / 路况摄像头源: 从 Argus 数据库抓取 live HLS 摄像头, ffmpeg 实测筛选, 生成 m3u。

数据源: GoSlowPoke168/Argus (215k+ 全球摄像头)。
- core.json (7MB): 压缩索引 (ft=3 为 m3u8, live=1 为实时, cc=国家)
- cameras.detail/N.json: 每 1000 条的真实 feed URL

实测结论: 中国(CN)摄像头为 0; 华语区仅澳门(MO, DSAT 路况)。
因此默认抓取华语区 + 若干高成功率地区(KR/GB/ID 等), ffmpeg 实测后保留可播源。
"""
from __future__ import annotations

import base64
import json
import time
from pathlib import Path

import httpx

from .verify import verify_urls

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "argus"
REPO = "GoSlowPoke168/Argus"
RAW = f"https://raw.githubusercontent.com/{REPO}/master/"
API_H = {"Accept": "application/vnd.github+json", "User-Agent": "tvsource/1.0"}

# 默认抓哪些国家(每国取前 N 条 live m3u8 摄像头)。
# 华语区(MO 澳门)优先, 其余按实测成功率/画质挑。
DEFAULT_COUNTRIES = ["MO", "KR", "GB", "ID", "US", "JP"]
PER_COUNTRY = 12

_COUNTRY_ZH = {
    "MO": "澳门", "KR": "韩国", "GB": "英国", "ID": "印尼",
    "US": "美国", "JP": "日本", "TH": "泰国", "GR": "希腊", "TR": "土耳其",
    "PL": "波兰", "RU": "俄罗斯", "ES": "西班牙", "FR": "法国", "DE": "德国",
}


def _get(path: str, use_api: bool = True) -> str:
    """取仓库文件。小文件走 API(稳), 大文件(>1MB)走 raw(带退避重试), 均缓存。"""
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / path.split("/")[-1]
    if f.exists() and f.stat().st_size > 0:
        return f.read_text(encoding="utf-8")
    api = f"https://api.github.com/repos/{REPO}/contents/{path}"
    if use_api:
        try:
            r = httpx.get(api, headers=API_H, timeout=60)
            if r.status_code == 200:
                txt = base64.b64decode(r.json()["content"]).decode("utf-8")
                f.write_text(txt, encoding="utf-8")
                return txt
        except Exception as e:  # noqa: BLE001
            print(f"  [cams] api 失败 {path.split('/')[-1]}: {e}")
    for a in range(5):
        try:
            r = httpx.get(RAW + path, headers={"User-Agent": "tvsource/1.0"}, timeout=150)
            r.raise_for_status()
            f.write_text(r.text, encoding="utf-8")
            return r.text
        except Exception as e:  # noqa: BLE001
            print(f"  [cams] raw retry {a + 1} {path.split('/')[-1]}: {e}")
            time.sleep(5 * (a + 1))
    raise SystemExit("下载失败: " + path)


def _load_core() -> dict:
    return json.loads(_get("public/cameras.core.json", use_api=False))


class _Feeds:
    """按需加载 cameras.detail/N.json 的 feed URL。"""

    def __init__(self):
        self._cache: dict[int, dict] = {}

    def _chunk(self, chunk: int) -> dict:
        if chunk not in self._cache:
            self._cache[chunk] = json.loads(
                _get(f"public/cameras.detail/{chunk}.json"))
        return self._cache[chunk]

    def url(self, i: int) -> str:
        return self._chunk(i // 1000)["feed"][i % 1000]

    def name(self, i: int) -> str:
        cid = self._chunk(i // 1000)["id"][i % 1000]
        # opencctv_dsat_dsat-100 -> 100
        tail = cid.rsplit("-", 1)[-1]
        return tail or cid


def pick_cameras(
    core: dict, feeds: _Feeds, countries: list[str], per_country: int
) -> list[tuple[str, str, str]]:
    """返回 [(country, name, url)], 各国 live m3u8 摄像头, 每国最多 per_country 条。"""
    cc_idx = {c: i for i, c in enumerate(core["ccDict"])}
    out: list[tuple[str, str, str]] = []
    for c in countries:
        if c not in cc_idx:
            continue
        ci = cc_idx[c]
        count = 0
        for i, ft in enumerate(core["ft"]):
            if ft != 3 or core["live"][i] != 1 or core["cc"][i] != ci:
                continue
            url = feeds.url(i)
            if not url.startswith("http"):
                continue
            name = f"{_COUNTRY_ZH.get(c, c)} {feeds.name(i)}"
            out.append((c, name, url))
            count += 1
            if count >= per_country:
                break
    return out


def build_cameras_m3u(
    countries: list[str] | None = None,
    per_country: int = PER_COUNTRY,
) -> tuple[str, list[dict]]:
    """抓取 + ffmpeg 实测, 返回 (m3u 文本, 实测明细)。只保留实测出画面的源。"""
    countries = countries or DEFAULT_COUNTRIES
    core = _load_core()
    feeds = _Feeds()
    picked = pick_cameras(core, feeds, countries, per_country)
    print(f"== 监控/路况摄像头: 候选 {len(picked)} 条, ffmpeg 实测筛选 ==")
    urls = [u for _, _, u in picked]
    results = verify_urls(urls, concurrency=6)
    # 按国家分组生成 m3u
    lines = ["#EXTM3U"]
    detail = []
    cur = ""
    for c, name, u in picked:
        r = results.get(u, {})
        detail.append({"country": c, "name": name, "url": u, **r})
        if not r.get("ok"):
            continue
        group = f"监控路况-{_COUNTRY_ZH.get(c, c)}"
        if group != cur:
            cur = group
        res = f"{r.get('width')}x{r.get('height')}"
        line_name = f"{name} {res}" if res and res != "0x0" else name
        lines.append(f'#EXTINF:-1 group-title="{group}",{line_name}')
        lines.append(u)
    text = "\r\n".join(lines) + "\r\n"
    ok = sum(1 for d in detail if d.get("ok"))
    print(f"  实测可播 {ok}/{len(detail)} 条 -> out/监控.m3u")
    return text, detail

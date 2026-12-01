"""ffmpeg 真实解码验证: 拉流实际解码, 取回真实分辨率/编码/帧率。

用途: 码率推断画质不可靠(HLS 有 overhead, >25Mbps 多为 1080p 而非 4K)。
只有实际解码才能拿到真实分辨率。本模块对"可用"的源解码 ~6s, 产出
url -> {ok, width, height, codec, fps} 的映射, 并回写到 variant 的
quality / quality_rank / resolution, 让最终 m3u 的画质标注以实测为准。
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .models import Channel

DECODE_SECONDS = 6
DECODE_TIMEOUT = 22
MAX_CONCURRENCY = 6


def find_ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    pkg = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if pkg.exists():
        for p in pkg.rglob("ffmpeg.exe"):
            return str(p)
    raise SystemExit("找不到 ffmpeg, 请先安装: winget install Gyan.FFmpeg")


FFMPEG = find_ffmpeg()


def _quality_from_height(h: int) -> tuple[str, int]:
    if h >= 2160:
        return "4K", 4
    if h >= 1080:
        return "1080p", 3
    if h >= 720:
        return "720p", 2
    if h > 0:
        return "SD", 1
    return "unknown", 0


def _decode(url: str) -> dict:
    """解码 6 秒, 返回 {ok, width, height, codec, fps, frames, error}."""
    cmd = [
        FFMPEG, "-hide_banner", "-loglevel", "info",
        "-rw_timeout", "8000000",
        "-t", str(DECODE_SECONDS),
        "-i", url,
        "-an", "-f", "null", "-",
    ]
    try:
        r = subprocess.run(
            cmd, capture_output=True, timeout=DECODE_TIMEOUT
        )
        s = (r.stderr or b"").decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "timeout", "width": 0, "height": 0,
                "codec": "", "fps": "", "frames": 0}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)[:100], "width": 0, "height": 0,
                "codec": "", "fps": "", "frames": 0}

    # 视频流行: Stream #0:0[0x0]: Video: h264 (High) (...), yuv420p, 720x576 ... 25 fps
    sm = re.search(r"Stream #\d+:\d+.*?: Video: (\w+)", s)
    rm = re.search(r": Video:.*?(\d{2,4})x(\d{2,4})\b", s)
    fpsm = re.search(r": Video:.*?(\d+(?:\.\d+)?) fps", s)
    fm = re.findall(r"frame=\s*(\d+)", s)
    width = int(rm.group(1)) if rm else 0
    height = int(rm.group(2)) if rm else 0
    codec = sm.group(1) if sm else ""
    fps = fpsm.group(1) if fpsm else ""
    frames = int(fm[-1]) if fm else 0
    ok = frames > 0 and height > 0
    err = ""
    if not ok:
        em = re.search(r"HTTP error (\d+)|Invalid data|Connection refused|timed? ?out", s)
        err = em.group(0) if em else (s[-60:].replace("\n", " ") or "no video frames")
    return {
        "ok": ok, "width": width, "height": height,
        "codec": codec, "fps": fps, "frames": frames, "error": err,
    }


def verify_urls(urls: list[str], concurrency: int = MAX_CONCURRENCY) -> dict[str, dict]:
    """并发解码, 返回 url -> result 映射。"""
    with ThreadPoolExecutor(concurrency) as ex:
        results = list(ex.map(_decode, urls))
    return {u: r for u, r in zip(urls, results)}


def apply_verify(channels: list[Channel], data: dict[str, dict]) -> int:
    """用实测分辨率覆盖 variant 的画质/分辨率/编码。返回被修正的 variant 数。

    - 实测出画面: 标 verified=True, 画质/分辨率以实测为准(最可信)
    - 实测过但没出画面: 标 ok=False(不可靠), 避免误导
    """
    changed = 0
    for ch in channels:
        for v in ch.variants:
            rec = data.get(v.url)
            if rec is None:
                continue
            if not rec.get("ok"):
                # 实测过但没出画面(DRM/超时/无效流) => 视为不可用
                if v.probed:
                    v.ok = False
                v.verified = False
                continue
            h = int(rec.get("height") or 0)
            if h <= 0:
                continue
            quality, rank = _quality_from_height(h)
            v.resolution = f"{rec.get('width')}x{rec.get('height')}"
            v.verified = True
            if v.quality != quality or v.quality_rank != rank:
                changed += 1
            v.quality = quality
            v.quality_rank = rank
            v.ok = True
    return changed


def load_verify(path: Path) -> dict:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            return {}
    return {}


def save_verify(data: dict[str, dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

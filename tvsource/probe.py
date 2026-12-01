"""HLS/HTTP stream probing: reachability, bandwidth estimation, quality detection."""
from __future__ import annotations

import asyncio
import json
import re
import time
from pathlib import Path
from urllib.parse import urljoin

import httpx

from .models import Channel, Variant

_BW_RE = re.compile(r"(?:AVERAGE-)?BANDWIDTH=(\d+)")
_RES_ATTR_RE = re.compile(r"RESOLUTION=(\d{3,4})x(\d{3,4})")


async def _fetch(client: httpx.AsyncClient, url: str, timeout: float) -> httpx.Response:
    return await client.get(url, timeout=timeout, follow_redirects=True)


async def _measure_media(
    client: httpx.AsyncClient,
    playlist_url: str,
    base_url: str,
    cfg: dict,
    variant: Variant,
) -> None:
    """Download the media playlist and one video segment; estimate bandwidth."""
    r = await _fetch(client, playlist_url, cfg["playlist_timeout"])
    if r.status_code != 200:
        raise RuntimeError(f"HTTP {r.status_code}")
    media = r.text
    base = str(r.url)

    codec_m = re.search(r"CODECS=\"([^\"]+)\"", media)
    if codec_m:
        variant.resolution = variant.resolution or codec_m.group(1)

    seg_url = None
    for line in media.splitlines():
        line = line.strip()
        if line and not line.startswith("#") and not seg_url:
            seg_url = urljoin(base, line)
    if not seg_url:
        raise RuntimeError("no segment in media playlist")

    got = await _download_bytes(client, seg_url, cfg, variant)
    if got < 1024:
        raise RuntimeError("segment too small / not video")

    variant.ok = True
    # infer quality from measured bandwidth when name gave no hint
    if variant.quality_rank == 0:
        variant.quality, variant.quality_rank = _infer_quality_from_speed(
            variant.speed_mbps)


async def _measure_direct(
    client: httpx.AsyncClient, url: str, cfg: dict, variant: Variant
) -> None:
    """Direct (non-HLS) media stream: measure download rate."""
    await _download_bytes(client, url, cfg, variant)
    variant.ok = variant.speed_mbps > 0 and variant.speed_mbps >= 0.1
    if variant.quality_rank == 0 and variant.ok:
        variant.quality, variant.quality_rank = _infer_quality_from_speed(
            variant.speed_mbps)


async def _download_bytes(
    client: httpx.AsyncClient, url: str, cfg: dict, variant: Variant
) -> float:
    """Stream up to max bytes for up to ~5s; store speed on variant. Returns bytes."""
    max_bytes = cfg.get("max_segment_bytes", 8 * 1024 * 1024)
    t0 = time.monotonic()
    got = 0
    async with client.stream(
        "GET", url, timeout=cfg["segment_timeout"], follow_redirects=True
    ) as sr:
        if sr.status_code != 200:
            raise RuntimeError(f"segment HTTP {sr.status_code}")
        async for chunk in sr.aiter_bytes(chunk_size=65536):
            got += len(chunk)
            if got >= max_bytes or (time.monotonic() - t0) > 5.0:
                break
    elapsed = max(time.monotonic() - t0, 0.05)
    speed_bps = (got / elapsed) * 8
    variant.speed_mbps = min(round(speed_bps / 1e6, 2), 100.0)
    return got


async def _probe_variant(
    client: httpx.AsyncClient,
    variant: Variant,
    cfg: dict,
    semaphore: asyncio.Semaphore,
) -> None:
    if not (variant.url.startswith("http://") or variant.url.startswith("https://")):
        variant.probed = True
        variant.ok = False
        variant.error = "non-http (rtmp etc.)"
        return

    async with semaphore:
        try:
            await asyncio.wait_for(
                _probe_variant_inner(client, variant, cfg), timeout=30.0
            )
        except asyncio.TimeoutError:
            variant.error = "timeout"
        except Exception as e:  # noqa: BLE001
            variant.error = type(e).__name__ + ": " + str(e)[:120]
        variant.probed = True


async def _probe_variant_inner(client: httpx.AsyncClient, variant: Variant,
                               cfg: dict) -> None:
    """The actual probing body (wrapped in wait_for by _probe_variant)."""
    t0 = time.monotonic()
    try:
        r = await _fetch(client, variant.url, cfg["playlist_timeout"])
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}")
        latency = int((time.monotonic() - t0) * 1000)
        body = r.text
        if not body.lstrip().startswith("#EXTM3U"):
            await _download_bytes(client, variant.url, cfg, variant)
            variant.ok = variant.speed_mbps > 0 and variant.speed_mbps >= 0.1
            variant.latency_ms = latency
            return

        if "#EXT-X-STREAM-INF" in body:
            media_url = await _pick_hls_variant(client, body, r.url, cfg)
        else:
            media_url = None

        target = media_url or variant.url
        await _measure_media(client, target, str(r.url), cfg, variant)
        variant.latency_ms = latency
    except asyncio.TimeoutError:
        variant.error = "timeout"
        raise
    except Exception as e:  # noqa: BLE001
        variant.error = type(e).__name__ + ": " + str(e)[:120]



async def probe_channels(
    channels: list[Channel], cfg: dict, cache: dict | None = None
) -> None:
    """Probe all variants of all channels concurrently (bounded by concurrency)."""
    semaphore = asyncio.Semaphore(cfg.get("concurrency", 8))
    headers = {"User-Agent": cfg.get("user_agent", "tvsource/1.0")}
    min_speed = cfg.get("min_speed_mbps", 0.0)

    async with httpx.AsyncClient(
        headers=headers, timeout=httpx.Timeout(30.0)
    ) as client:
        tasks = []
        for ch in channels:
            for v in ch.variants:
                if cache and v.url in cache:
                    c = cache[v.url]
                    v.probed = True
                    v.ok = c.get("ok", False)
                    v.speed_mbps = c.get("speed_mbps", 0.0)
                    v.latency_ms = c.get("latency_ms", 0)
                    v.error = c.get("error", "")
                    if v.quality_rank == 0 and v.ok:
                        v.quality, v.quality_rank = _infer_quality_from_speed(
                            v.speed_mbps)
                    continue
                tasks.append(_probe_variant(client, v, cfg, semaphore))

        state = {"done": 0}

        async def wrap(t):
            await t
            state["done"] += 1
            if state["done"] % 25 == 0 or state["done"] == len(tasks):
                print(f"  进度: {state['done']}/{len(tasks)}")

        if tasks:
            await asyncio.gather(*(wrap(t) for t in tasks))

    for ch in channels:
        for v in ch.variants:
            if v.ok and min_speed and v.speed_mbps < min_speed:
                v.ok = False
                v.error = f"too slow ({v.speed_mbps}Mbps < {min_speed})"


def _infer_quality_from_speed(mb: float) -> tuple[str, int]:
    if mb > 25:
        return "4K", 4
    if mb > 12:
        return "1080p", 3
    if mb > 4:
        return "720p", 2
    return "SD", 1


def apply_cache(channels: list[Channel], cache: dict) -> None:
    """Apply cached probe results to channels, inferring quality from speed
    when the display name gave no hint."""
    for ch in channels:
        for v in ch.variants:
            if v.url in cache:
                c = cache[v.url]
                v.probed = True
                v.ok = c.get("ok", False)
                v.speed_mbps = c.get("speed_mbps", 0.0)
                v.latency_ms = c.get("latency_ms", 0)
                v.error = c.get("error", "")
                if v.quality_rank == 0 and v.ok:
                    v.quality, v.quality_rank = _infer_quality_from_speed(
                        v.speed_mbps)


def load_cache(path: Path) -> dict:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            return {}
    return {}


def save_cache(channels: list[Channel], path: Path, ttl_hours: float = 24.0) -> dict:
    """Persist probe results, keeping prior entries still within TTL."""
    now = time.time()
    data = {}
    for url, rec in load_cache(path).items():
        if now - rec.get("ts", 0) < ttl_hours * 3600:
            data[url] = rec
    for ch in channels:
        for v in ch.variants:
            if v.probed:
                data[v.url] = {
                    "ok": v.ok,
                    "speed_mbps": v.speed_mbps,
                    "latency_ms": v.latency_ms,
                    "error": v.error,
                    "quality": v.quality,
                    "ts": now,
                }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return data


async def _pick_hls_variant(
    client: httpx.AsyncClient, body: str, base_url: str, cfg: dict
) -> str | None:
    """Choose the best media variant from a master playlist."""
    candidates = []
    lines = body.splitlines()
    for i, line in enumerate(lines):
        if line.startswith("#EXT-X-STREAM-INF"):
            bw_m = _BW_RE.search(line)
            bw = int(bw_m.group(1)) if bw_m else 0
            for nxt in lines[i + 1 : i + 3]:
                nxt = nxt.strip()
                if nxt and not nxt.startswith("#"):
                    candidates.append((bw, nxt))
                    break
    if not candidates:
        return None
    cap = cfg.get("max_bandwidth_bps", 0)
    below = [c for c in candidates if cap == 0 or c[0] <= cap] or candidates
    _, url = max(below, key=lambda c: c[0])
    return urljoin(str(base_url), url)

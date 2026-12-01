"""M3U parsing and generation, plus quality classification."""
from __future__ import annotations

import re
from urllib.parse import urljoin

from .models import Channel, Variant

# quality hints in display names / attributes (case-insensitive patterns)
_QUALITY_PATTERNS = [
    (r"8K", "8K", 5),
    (r"4K|2160P", "4K", 4),
    (r"1080P|FHD|FULL HD", "1080p", 3),
    (r"720P|1280X720|HD", "720p", 2),
    (r"576P|540P|SD|480P|576I", "SD", 1),
]
_UNKNOWN_RANK = 0

_RES_RE = re.compile(r"(\d{3,4})x(\d{3,4})", re.IGNORECASE)


def classify_quality(text: str) -> tuple[str, int]:
    """Return (quality_label, rank) by inspecting a name or attribute string."""
    t = (text or "").upper()
    for pattern, label, rank in _QUALITY_PATTERNS:
        if re.search(pattern, t):
            return label, rank
    # resolution heuristic
    m = _RES_RE.search(text or "")
    if m:
        h = int(m.group(2))
        if h >= 2160:
            return "4K", 4
        if h >= 1080:
            return "1080p", 3
        if h >= 720:
            return "720p", 2
        return "SD", 1
    return "unknown", _UNKNOWN_RANK


def _parse_extinf(line: str) -> dict:
    """Parse an #EXTINF line into attributes + display name."""
    m = re.match(r"#EXTINF:\s*([-0-9.]+)(.*)$", line)
    if not m:
        return {}
    rest = m.group(2).strip()
    # find the closing quote of the LAST quoted attribute; the display name
    # starts at the comma right after it (handles group-title="a,b" safely)
    quotes = list(re.finditer(r'"', rest))
    if quotes:
        end_q = quotes[-1].end()
        cm = rest.find(",", end_q)
        attr_part = rest[:cm] if cm != -1 else rest
        name = rest[cm + 1 :] if cm != -1 else ""
    else:
        cm = rest.find(",")
        attr_part, name = (rest[:cm], rest[cm + 1 :]) if cm != -1 else (rest, "")
    attrs: dict[str, str] = {}
    for am in re.finditer(r'([a-z0-9-]+)="([^"]*)"', attr_part):
        attrs[am.group(1)] = am.group(2)
    # group-title may be unquoted
    if "group-title" not in attrs:
        gt = re.search(r"group-title=([^,]+)", attr_part)
        if gt:
            attrs["group-title"] = gt.group(1)
    return {"name": (name or "").strip(), **attrs}


def parse_m3u(text: str, source_id: str) -> list[Channel]:
    """Parse m3u/m3u8 text into a flat list of Channels (one variant each)."""
    channels: list[Channel] = []
    pending: dict | None = None

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("#EXTM3U"):
            continue
        if line.startswith("#EXTINF"):
            info = _parse_extinf(line)
            if not info:
                pending = None
                continue
            pending = info
            continue
        if line.startswith("#EXTVLCOPT"):
            continue
        if line.startswith("#"):
            continue
        # a URL line
        url = line
        if pending is None:
            pending = {"name": ""}
        raw_name = (pending.get("name") or "").strip()
        name = raw_name
        if name.lower().startswith("http"):
            name = ""  # malformed entry where the URL leaked into the name
        tvg_id = pending.get("tvg-id", "")
        logo = pending.get("tvg-logo", "")
        group = pending.get("group-title", "")
        label, rank = classify_quality(raw_name)
        res_m = _RES_RE.search(raw_name)
        resolution = f"{res_m.group(1)}x{res_m.group(2)}" if res_m else ""
        variant = Variant(
            url=url,
            quality=label,
            quality_rank=rank,
            resolution=resolution,
            geo_blocked="[GEO" in raw_name.upper(),
            not_24_7="NOT 24/7" in raw_name.upper(),
            source_id=source_id,
        )
        key = tvg_id.split("@")[0] if tvg_id else (_channel_key(raw_name) or url)
        ch = Channel(
            key=key,
            name=name,
            logo=logo,
            group=group,
            tvg_id=tvg_id.split("@")[0] if tvg_id else "",
            variants=[variant],
        )
        channels.append(ch)
        pending = None
    return channels


def _channel_key(name: str) -> str:
    n = re.sub(r"[（(].*?[)）]", "", name)   # drop parentheticals
    n = re.sub(r"[\s\-_/]+", "", n)
    return n.upper()


def merge_channels(channels: list[Channel]) -> list[Channel]:
    """Merge channels that share the same key into one Channel with multiple variants."""
    merged: dict[str, Channel] = {}
    for ch in channels:
        if ch.key in merged:
            target = merged[ch.key]
            for v in ch.variants:
                if all(x.url != v.url for x in target.variants):
                    target.variants.append(v)
            if not target.logo and ch.logo:
                target.logo = ch.logo
            if not target.group and ch.group:
                target.group = ch.group
            # prefer a nicer real name (longer, and not a URL placeholder)
            if ch.name and not ch.name.lower().startswith("http") \
                    and len(ch.name) > len(target.name):
                target.name = ch.name
        else:
            merged[ch.key] = ch
    return list(merged.values())


def generate_m3u(
    channels: list[Channel],
    alternates: int = 1,
    only_working: bool = False,
) -> str:
    """Generate an m3u playlist. Each channel gets its best variant + N alternates."""
    lines = ["#EXTM3U"]
    for ch in channels:
        ranked = ch.ranked_variants()
        if only_working:
            ranked = [v for v in ranked if v.ok]
        if not ranked:
            continue
        picks = ranked[: 1 + max(0, alternates)]
        for i, v in enumerate(picks):
            tag = "" if i == 0 else f" (备选{i})"
            note = ""
            if v.verified and v.resolution:
                # 实测出画面: 标注真实分辨率(最可信)
                note = f" {v.quality} {v.resolution}"
            elif v.quality in ("4K", "1080p", "720p", "SD"):
                # 未实测: 按码率推断, 加"未验证"避免误导
                note = f" {v.quality} 未验证"
            if v.speed_mbps > 0:
                note += f" {v.speed_mbps:.1f}Mbps"
            display = f"{ch.name or ch.key or '(未命名)'}{tag}{note}"
            attrs = f'tvg-id="{ch.key}"' if ch.key else ""
            if ch.logo:
                attrs += f' tvg-logo="{ch.logo}"'
            attrs += f' group-title="{ch.group or "TV"}"'
            lines.append(f"#EXTINF:-1 {attrs},{display}")
            lines.append(v.url)
    return "\r\n".join(lines) + "\r\n"

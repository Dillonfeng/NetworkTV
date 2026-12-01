"""Channel curation: filter, sort, and build the final curated playlist."""
from __future__ import annotations

from .models import Channel


def filter_channels(
    channels: list[Channel],
    group: str | None = None,
    min_quality_rank: int = 0,
    allow_unprobed: bool = False,
) -> list[Channel]:
    """Return channels matching the given filters, sorted for display."""

    def keep(ch: Channel) -> bool:
        if group and ch.group != group:
            return False
        if allow_unprobed:
            return bool(ch.variants)
        return any(v.ok for v in ch.variants)

    out = []
    for ch in channels:
        if not keep(ch):
            continue
        if min_quality_rank > 0 and ch.best is None:
            continue
        if min_quality_rank > 0 and ch.best.quality_rank < min_quality_rank:
            continue
        out.append(ch)

    out.sort(key=lambda c: ((c.group or "未分组"), c.name.lower()))
    return out


def groups_of(channels: list[Channel]) -> list[str]:
    gs = sorted({c.group for c in channels if c.group})
    if any(not c.group for c in channels):
        gs.insert(0, "")
    return gs


def summarize(channels: list[Channel]) -> dict:
    total = len(channels)
    working = sum(1 for c in channels if any(v.ok for v in c.variants))
    by_quality: dict[str, int] = {}
    for c in channels:
        b = c.best
        if b and b.ok:
            by_quality[b.quality] = by_quality.get(b.quality, 0) + 1
    return {"total": total, "working": working, "by_quality": by_quality}

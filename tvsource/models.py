"""Data models for channels and probe results."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Variant:
    """A single playable URL for a channel."""

    url: str
    quality: str            # "4K" | "1080p" | "720p" | "SD" | "unknown"
    quality_rank: int       # higher = better (4K=4, 1080p=3, 720p=2, SD=1, unknown=0)
    resolution: str = ""    # e.g. "1920x1080" from HLS RESOLUTION attr
    bandwidth: int = 0      # variant AVERAGE-BANDWIDTH / BANDWIDTH (bps)
    geo_blocked: bool = False
    not_24_7: bool = False
    source_id: str = ""     # which playlist this variant came from

    # probe results
    probed: bool = False
    ok: bool = False
    speed_mbps: float = 0.0
    latency_ms: int = 0
    error: str = ""
    # ffmpeg 实测解码出画面 => 画质/分辨率以实测为准(最可信)
    verified: bool = False


@dataclass
class Channel:
    """A TV channel, with one or more candidate variants."""

    key: str                # canonical id (tvg-id or normalized name)
    name: str
    logo: str = ""
    group: str = ""
    tvg_id: str = ""
    variants: list[Variant] = field(default_factory=list)

    @property
    def best(self) -> Variant | None:
        """Best variant after ranking (probed first, then quality, then speed)."""
        if not self.variants:
            return None
        ranked = self.ranked_variants()
        return ranked[0]

    def ranked_variants(self) -> list[Variant]:
        def score(v: Variant) -> tuple:
            # 优先级: 实测出画面(最可信) > 未实测/未验证 > 实测过但没画面
            # 同档内再按 画质 > 带宽 > 速度
            if v.probed and v.ok:
                tier = 2 if v.verified else 1
            elif not v.probed:
                tier = 1
            else:
                tier = 0
            return (
                -tier,
                -v.quality_rank,
                -v.bandwidth,
                -v.speed_mbps,
            )
        return sorted(self.variants, key=score)

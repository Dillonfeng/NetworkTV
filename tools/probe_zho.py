# -*- coding: utf-8 -*-
"""Probe the 200+ 海外华语 (zho) pool and keep only sources that actually play.

Reads data/iptv-org-zho.m3u, runs the project's httpx speed probe (no ffmpeg
needed), keeps channels with at least one working variant, drops any URL already
in out/精选.m3u, and writes out/海外.m3u in the same format as the curated
playlist. Run:

    python tools/probe_zho.py
"""
from __future__ import annotations

import asyncio
import io
import json
import os
from collections import Counter
from pathlib import Path

import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tvsource.m3u import parse_m3u, generate_m3u, merge_channels
from tvsource.probe import probe_channels, save_cache, load_cache

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(HERE, "data")
OUT = os.path.join(HERE, "out")


def main():
    cfg = json.loads(io.open(os.path.join(HERE, "config.json"), encoding="utf-8").read())
    pcfg = dict(cfg["probe"])
    pcfg["concurrency"] = 8

    text = io.open(os.path.join(DATA, "iptv-org-zho.m3u"), encoding="utf-8").read()
    chans = merge_channels(parse_m3u(text, "zho"))
    print("zho 池子: %d 个频道" % len(chans))

    # URLs already in 精选 -> skip
    jx = io.open(os.path.join(OUT, "精选.m3u"), encoding="utf-8").read()
    jx_urls = {l.strip() for l in jx.splitlines()
               if l.strip().startswith("http://") or l.strip().startswith("https://")}

    cache = load_cache(Path(os.path.join(DATA, "probe_cache.json")))
    print("== 测速 (%d 频道, 并发 8) ==" % len(chans))
    asyncio.run(probe_channels(chans, pcfg, cache))
    save_cache(chans, Path(os.path.join(DATA, "probe_cache.json")))

    keep = []
    dropped_dup = 0
    for c in chans:
        ok = any(v.ok for v in c.variants)
        if not ok:
            continue
        # if the only working URLs are already in 精选, skip
        new_urls = [v for v in c.variants if v.ok and v.url not in jx_urls]
        if not new_urls:
            dropped_dup += 1
            continue
        c.variants = new_urls
        keep.append(c)

    print("可播(去重后新增): %d 个 | 与精选重复跳过: %d 个" % (len(keep), dropped_dup))
    by = Counter(c.group or "?" for c in keep)
    for k, n in by.most_common():
        print("   %-14s %d" % (k, n))

    m3u = generate_m3u(keep, alternates=1, only_working=True)
    dest = os.path.join(OUT, "海外.m3u")
    io.open(dest, "w", encoding="utf-8").write(m3u)
    print("已写入 %s" % dest)


if __name__ == "__main__":
    main()

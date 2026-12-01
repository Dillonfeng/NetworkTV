"""Command line interface for tvsource."""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path

import httpx

from .curate import filter_channels, groups_of, summarize
from .m3u import generate_m3u, merge_channels, parse_m3u
from .probe import apply_cache, load_cache, probe_channels, save_cache
from .verify import (FFMPEG, apply_verify, load_verify, save_verify, verify_urls)
from . import cameras as cams
from . import cncams as cnc

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "out"


def _cfg() -> dict:
    return json.loads((ROOT / "config.json").read_text(encoding="utf-8"))


def _fetch_sources(cfg: dict) -> list:
    print("== 抓取直播源 ==")
    all_chs = []
    for s in cfg["sources"]:
        path = DATA / f"{s['id']}.m3u"
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with httpx.Client(
                headers=s.get("headers", {"User-Agent": "tvsource/1.0"}),
                timeout=60.0,
            ) as c:
                for attempt in range(3):
                    try:
                        r = c.get(s["url"])
                        r.raise_for_status()
                        text = r.text
                        break
                    except Exception:
                        if attempt == 2:
                            raise
                        time.sleep(2 * (attempt + 1))
        except Exception as e:  # noqa: BLE001
            print(f"  [跳过] {s['name']}: {e}")
            continue
        path.write_text(text, encoding="utf-8")
        chs = parse_m3u(text, s["id"])
        print(f"  [OK] {s['name']}: {len(chs)} 条 -> {path}")
        all_chs.extend(chs)
    merged = merge_channels(all_chs)
    print(f"== 合并去重: {len(all_chs)} 条 -> {len(merged)} 个频道 ==")
    return merged


def cmd_fetch(cfg: dict, args) -> None:
    _fetch_sources(cfg)


def cmd_probe(cfg: dict, args) -> None:
    merged = _fetch_sources(cfg)
    pcfg = dict(cfg["probe"])
    if args.limit:
        merged = merged[: args.limit]
        print(f"(仅测前 {args.limit} 个频道)")
    cache_path = DATA / "probe_cache.json"
    cache = {} if args.no_cache else load_cache(cache_path)
    t0 = time.time()
    print(f"== 测速 {len(merged)} 个频道 (并发 {pcfg['concurrency']}) ==")
    asyncio.run(probe_channels(merged, pcfg, cache))
    save_cache(merged, cache_path)
    print(f"耗时 {time.time() - t0:.1f}s, 缓存已写入 {cache_path}")
    _print_top(merged)


def _run_verify(merged: list, verbose: bool = True) -> int:
    """对"可用"的源跑 ffmpeg 实测, 回写画质/分辨率到 variant, 返回修正数。"""
    verify_cache = load_verify(DATA / "verify_cache.json")
    urls = [v.url for c in merged for v in c.variants
            if v.ok and (v.url.startswith("http://") or v.url.startswith("https://"))]
    urls = list(dict.fromkeys(urls))  # 去重保序
    todo = [u for u in urls if u not in verify_cache]
    if todo:
        if verbose:
            print(f"== ffmpeg 实测画质: {len(todo)}/{len(urls)} 个源需解码 "
                  f"(每个拉流 6s, 并发 6) ==")
        fresh = verify_urls(todo)
        verify_cache.update({u: r for u, r in fresh.items() if r.get("ok")})
        save_verify(verify_cache, DATA / "verify_cache.json")
    changed = apply_verify(merged, verify_cache)
    if verbose:
        okc = sum(1 for u in urls if verify_cache.get(u, {}).get("ok"))
        print(f"  实测通过 {okc}/{len(urls)} 个源, 修正画质标注 {changed} 处 "
              f"(缓存: data\\verify_cache.json)")
    return changed


def cmd_verify(cfg: dict, args) -> None:
    """单独跑 ffmpeg 实测(复用 probe 缓存判断哪些源可用)。"""
    cache = load_cache(DATA / "probe_cache.json")
    if not cache:
        print("没有 probe 缓存, 请先运行: python -m tvsource.cli probe")
        return
    merged = _fetch_sources(cfg)
    apply_cache(merged, cache)
    urls = [v.url for c in merged for v in c.variants
            if v.ok and (v.url.startswith("http://") or v.url.startswith("https://"))]
    urls = list(dict.fromkeys(urls))
    print(f"== 对 {len(urls)} 个可用源做 ffmpeg 实测解码 ==")
    fresh = verify_urls(urls)
    ok = sum(1 for r in fresh.values() if r.get("ok"))
    print(f"\n✅ 实测出画面: {ok}/{len(fresh)} 个源")
    for u, r in fresh.items():
        if r.get("ok"):
            print(f"  {r['width']}x{r['height']} {r['codec']} {r.get('fps','')}fps  {u[:70]}")
    if len(fresh) - ok:
        print("❌ 失败:")
        for u, r in fresh.items():
            if not r.get("ok"):
                print(f"  {r.get('error','fail')[:32]:<32} {u[:70]}")
    # 合并入缓存并展示回写效果
    merged_cache = load_verify(DATA / "verify_cache.json")
    merged_cache.update({u: r for u, r in fresh.items() if r.get("ok")})
    save_verify(merged_cache, DATA / "verify_cache.json")
    changed = apply_verify(merged, merged_cache)
    print(f"\n画质标注已按实测修正 {changed} 处 -> data\\verify_cache.json")
    print("重新生成精选: python -m tvsource.cli curate")


def cmd_curate(cfg: dict, args) -> None:
    merged = _fetch_sources(cfg)
    cache = load_cache(DATA / "probe_cache.json")
    apply_cache(merged, cache)
    # 用 ffmpeg 实测分辨率覆盖码率推断的画质(让标注准确)
    if not getattr(args, "no_verify", False):
        _run_verify(merged)
    ccfg = cfg.get("curate", {})
    channels = filter_channels(
        merged,
        group=args.group,
        allow_unprobed=bool(args.allow_unprobed),
    )
    text = generate_m3u(
        channels,
        alternates=ccfg.get("alternates", 1),
        only_working=not args.allow_unprobed,
    )
    outpath = Path(args.out) if args.out else OUT / "精选.m3u"
    outpath.parent.mkdir(parents=True, exist_ok=True)
    outpath.write_text(text, encoding="utf-8")
    s = summarize(channels)
    print(f"== 精选完成: {s['working']}/{s['total']} 个频道可用 ==")
    print(f"  质量分布: {s['by_quality']}")
    print(f"  输出: {outpath}")
    rp = outpath.with_suffix(".report.txt")
    _write_report(channels, rp)
    print(f"  报告: {rp}")


def cmd_all(cfg: dict, args) -> None:
    cmd_probe(cfg, args)
    cmd_curate(cfg, args)


def cmd_cameras(cfg: dict, args) -> None:
    """从 Argus 抓取全球监控/路况摄像头, ffmpeg 实测筛选后生成 out/监控.m3u。"""
    countries = [c.strip().upper() for c in args.country.split(",") if c.strip()] \
        if args.country else None
    text, detail = cams.build_cameras_m3u(
        countries=countries, per_country=args.per)
    OUT.mkdir(parents=True, exist_ok=True)
    outpath = Path(args.out) if args.out else OUT / "监控.m3u"
    outpath.parent.mkdir(parents=True, exist_ok=True)
    outpath.write_text(text, encoding="utf-8")
    ok = [d for d in detail if d.get("ok")]
    from collections import Counter
    by_c = Counter(d["country"] for d in ok)
    print(f"  按国家: {dict(by_c)}")
    print(f"  输出: {outpath}  (可播 {len(ok)}/{len(detail)})")
    for d in ok:
        print(f"    [{d['country']}] {d['width']}x{d['height']} {d['name']}")


def cmd_cncams(cfg: dict, args) -> None:
    """抓取国内城市监控/城市直播固定机位, ffmpeg 实测后生成 out/国内监控.m3u。"""
    verify = not getattr(args, "no_verify", False)
    text, detail = cnc.build_cncams_m3u(verify=verify)
    OUT.mkdir(parents=True, exist_ok=True)
    outpath = Path(args.out) if args.out else OUT / "国内监控.m3u"
    outpath.parent.mkdir(parents=True, exist_ok=True)
    outpath.write_text(text, encoding="utf-8")
    ok = [d for d in detail if d.get("ok")] if verify else detail
    from collections import Counter
    by_c = Counter(d["city"] for d in ok)
    print(f"  按城市: {dict(by_c)}")
    print(f"  输出: {outpath}  (可播 {len(ok)}/{len(detail)})")
    for d in ok:
        res = f"{d.get('width')}x{d.get('height')}" if d.get("ok") else ""
        print(f"    [{d['city']}] {res}  {d['name']}  {d['url']}")


def _print_top(channels, n: int = 20) -> None:
    working = [c for c in channels if c.best and c.best.ok]
    working.sort(key=lambda c: (-c.best.quality_rank, -c.best.speed_mbps))
    print(f"\n== 前 {min(n, len(working))} 个可用频道(按质量/速度) ==")
    for c in working[:n]:
        b = c.best
        alts = sum(1 for v in c.variants if v.ok and v is not b)
        print(
            f"  {c.name[:24]:<24} {b.quality:<6} {b.speed_mbps:>6}Mbps "
            f"{b.latency_ms:>5}ms 备选{alts}"
        )
    s = summarize(channels)
    print(f"\n合计: {s['working']}/{s['total']} 可用, 质量分布 {s['by_quality']}")


def _write_report(channels, path: Path) -> None:
    lines = [f"精选报告  {time.strftime('%Y-%m-%d %H:%M:%S')}", "=" * 60, ""]
    cur = None
    for c in channels:
        g = c.group or "未分组"
        if g != cur:
            cur = g
            lines.append(f"[{g}]")
        b = c.best
        status = "可用" if (b and b.ok) else "不可用"
        spd = f"{b.speed_mbps}Mbps {b.quality}" if (b and b.ok) else "-"
        alts = sum(1 for v in c.variants if v.ok and v is not b)
        lines.append(f"  {c.name:<28} {status}  {spd:<18} 备选源:{alts}")
    path.write_text("\r\n".join(lines), encoding="utf-8")


def main(argv=None) -> int:
    p = argparse.ArgumentParser(
        prog="tvsource", description="m3u 直播源整理 + 测速工具"
    )
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("fetch", help="抓取并合并所有数据源")

    sp = sub.add_parser("probe", help="测速所有频道")
    sp.add_argument("--limit", type=int, default=0, help="仅测前 N 个频道")
    sp.add_argument("--no-cache", action="store_true", help="忽略缓存重新测速")

    sv = sub.add_parser("verify",
                        help="对可用源做 ffmpeg 实测解码, 按真实分辨率修正画质标注")

    sc = sub.add_parser("curate", help="生成精选 m3u + 报告")
    sc.add_argument("--group", type=str, default=None, help="仅保留某分组(如 General)")
    sc.add_argument("--allow-unprobed", action="store_true",
                    help="保留未测/不可用频道")
    sc.add_argument("--out", type=str, default=None, help="输出文件路径")
    sc.add_argument("--no-verify", action="store_true",
                    help="跳过 ffmpeg 实测, 直接用码率推断的画质")

    sa = sub.add_parser("all", help="测速 + 生成精选")
    sa.add_argument("--limit", type=int, default=0)
    sa.add_argument("--no-cache", action="store_true")
    sa.add_argument("--group", type=str, default=None)
    sa.add_argument("--allow-unprobed", action="store_true")
    sa.add_argument("--out", type=str, default=None)
    sa.add_argument("--no-verify", action="store_true",
                    help="跳过 ffmpeg 实测, 直接用码率推断的画质")

    sc2 = sub.add_parser(
        "cameras",
        help="从 Argus 抓取全球监控/路况摄像头, 实测后生成 监控.m3u (中国源为 0, 含澳门/韩国/英国等)")
    sc2.add_argument("--country", type=str, default=None,
                     help="限定国家, 逗号分隔 (如 MO,KR,GB); 默认 MO,KR,GB,ID,US,JP")
    sc2.add_argument("--per", type=int, default=cams.PER_COUNTRY,
                     help="每国最多抓几条候选摄像头")
    sc2.add_argument("--out", type=str, default=None, help="输出文件路径")

    sc3 = sub.add_parser(
        "cncams",
        help="抓取国内城市监控/城市直播固定机位(当前含青岛), 实测后生成 国内监控.m3u")
    sc3.add_argument("--no-verify", action="store_true",
                     help="跳过 ffmpeg 实测, 直接输出全部候选源")
    sc3.add_argument("--out", type=str, default=None, help="输出文件路径")

    args = p.parse_args(argv)
    cfg = _cfg()
    if args.cmd == "fetch":
        cmd_fetch(cfg, args)
    elif args.cmd == "probe":
        cmd_probe(cfg, args)
    elif args.cmd == "verify":
        cmd_verify(cfg, args)
    elif args.cmd == "curate":
        cmd_curate(cfg, args)
    elif args.cmd == "all":
        cmd_all(cfg, args)
    elif args.cmd == "cameras":
        cmd_cameras(cfg, args)
    elif args.cmd == "cncams":
        cmd_cncams(cfg, args)
    return 0


if __name__ == "__main__":
    sys.exit(main())

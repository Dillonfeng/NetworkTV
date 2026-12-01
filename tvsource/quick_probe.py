"""快速 ffmpeg 批量解码探测: 对精选.m3u 里所有源实际解码 6 秒验证能出画面。"""
from __future__ import annotations

import concurrent.futures as cf
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tvsource.decode_test import FFMPEG  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "out"


def probe(u: str) -> dict:
    import subprocess
    try:
        r = subprocess.run(
            [FFMPEG, "-hide_banner", "-loglevel", "info",
             "-rw_timeout", "8000000", "-t", "6", "-i", u, "-an", "-f", "null", "-"],
            capture_output=True, timeout=22)
        s = r.stderr.decode("utf-8", "replace")
        # Stream line: "Stream #0:0[0x0]: Video: h264 (High) (...), yuv420p, 720x576 [SAR...], 25 fps"
        sm = re.search(r"Stream #\d+:\d+.*?: Video: ([\w]+)", s)
        rm = re.search(r": Video:.*?(\d{2,4})x(\d{2,4})\b", s)
        fpsm = re.search(r": Video:.*?(\d+(?:\.\d+)?) fps", s)
        fm = re.findall(r"frame=\s*(\d+)", s)
        if sm and rm and fm and int(fm[-1]) > 0:
            info = f"{rm.group(1)}x{rm.group(2)} {sm.group(1)}"
            if fpsm:
                info += f" {fpsm.group(1)}fps"
            info += f" frames={fm[-1]}"
            return {"ok": True, "info": info, "url": u}
        err = re.search(r"HTTP error (\d+)|Invalid data|Connection refused|timed? ?out", s)
        return {"ok": False, "info": err.group(0) if err else s[-60:].replace("\n", " "), "url": u}
    except subprocess.TimeoutExpired:
        return {"ok": False, "info": "timeout", "url": u}


def main():
    urls = [l.strip() for l in
            (OUT / "精选.m3u").read_text(encoding="utf-8").splitlines()
            if l.startswith(("http://", "https://"))]
    print(f"共 {len(urls)} 个源, ffmpeg 实际解码 6s 验证...\n")
    with cf.ThreadPoolExecutor(6) as ex:
        res = list(ex.map(probe, urls))
    ok = [r for r in res if r["ok"]]
    print(f"✅ 解码成功: {len(ok)}/{len(res)}\n")
    for r in ok:
        print(f"  ✅ {r['info']:<32} {r['url']}")
    if len(res) - len(ok):
        print("\n❌ 失败:")
        for r in [x for x in res if not x["ok"]]:
            print(f"  ❌ {r['info'][:40]:<40} {r['url']}")
    OUT.joinpath("decode_test.json").write_text(
        json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n报告: {OUT}\\decode_test.json")


if __name__ == "__main__":
    main()

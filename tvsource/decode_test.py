"""真实媒体流解码测试:用 ffmpeg 实际拉流解码,验证能出画面。

对精选列表中的每个可用源:
  ffmpeg 拉流 6 秒 -> 解析输出:
    - 是否解码出视频帧 (decoded video frames)
    - 真实分辨率 (video stream width x height)
    - 视频编码 (h264/hevc...)
    - 帧率 fps
    - 平均码率
输出 JSON 报告 + 控制台表格。
"""
from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out"
DECODE_SECONDS = 6
MAX_CONCURRENCY = 6


def _find_ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    # winget install location
    pkg = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if pkg.exists():
        for p in pkg.rglob("ffmpeg.exe"):
            return str(p)
    raise SystemExit("找不到 ffmpeg,请先安装: winget install Gyan.FFmpeg")


FFMPEG = _find_ffmpeg()
print(f"使用 ffmpeg: {FFMPEG}")


def _ffprobe_streams(url: str, timeout: int = 15) -> dict:
    """ffprobe: 获取流的真实分辨率/编码/帧率(不解码,快)。"""
    cmd = [
        FFMPEG, "-hide_banner", "-loglevel", "error",
        "-rw_timeout", str(timeout * 1000000),
        "-i", url,
    ]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True,
                           timeout=timeout, encoding="utf-8", errors="replace")
        out = (r.stdout or "") + (r.stderr or "")
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "ffprobe timeout"}
    res = {"ok": True, "width": 0, "height": 0, "codec": "",
           "fps": "", "bitrate": ""}
    # 视频流参数
    vm = re.search(r"Stream #\d+:\d+(?:\(\w+\))?: video: ([a-z0-9_]+),", out)
    if vm:
        res["codec"] = vm.group(1)
    dm = re.search(r"video: ([a-z0-9_]+), \d+ fps,.*? (\d+)x(\d+)", out)
    if dm:
        res["codec"] = res["codec"] or dm.group(1)
        res["width"] = int(dm.group(2))
        res["height"] = int(dm.group(3))
    fm = re.search(r"(\d+(?:\.\d+)?) fps", out)
    if fm:
        res["fps"] = fm.group(1)
    bm = re.search(r"bitrate:\s*(\d+) kb/s", out)
    if bm:
        res["bitrate"] = f"{int(bm.group(1))//1000}Mbps"
    return res


async def _decode_test(client: httpx.AsyncClient, url: str,
                       sem: asyncio.Semaphore) -> dict:
    """ffmpeg 解码测试: 拉流并真正解码出帧。"""
    async with sem:
        cmd = [
            FFMPEG, "-hide_banner", "-loglevel", "info",
            "-rw_timeout", "8000000",
            "-t", str(DECODE_SECONDS),
            "-i", url,
            "-an", "-f", "null", "-",
        ]
        try:
            r = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            _, err = await asyncio.wait_for(r.communicate(), timeout=20)
            out = (err or b"").decode("utf-8", "replace")
        except asyncio.TimeoutError:
            return {"ok": False, "error": "decode timeout", "frames": 0}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": str(e)[:100], "frames": 0}

        frames_m = re.findall(r"frame=\s*(\d+)", out)
        frames = int(frames_m[-1]) if frames_m else 0
        # 真实分辨率(来自解码后的 stream)
        dm = re.search(r"(\d{2,4})x(\d{2,4})\[", out)
        res_m = re.search(r"video:(\s*[\w]+),.*?(\d{2,4})x(\d{2,4})", out)
        width = height = 0
        codec = ""
        if res_m:
            codec = res_m.group(1).strip()
            width, height = int(res_m.group(2)), int(res_m.group(3))
        elif dm:
            width, height = int(dm.group(1)), int(dm.group(2))
        ok = frames > 0 and width > 0
        return {
            "ok": ok,
            "frames": frames,
            "width": width,
            "height": height,
            "codec": codec,
            "error": "" if ok else "no video frames decoded",
        }


def _load_curated_channels():
    """从 精选.m3u 读取 (name, url) 列表。"""
    path = OUT / "精选.m3u"
    if not path.exists():
        print("先运行 python -m tvsource.cli all 生成精选.m3u")
        sys.exit(1)
    items = []
    lines = path.read_text(encoding="utf-8").splitlines()
    name = ""
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("#EXTINF"):
            name = line.split(",", 1)[-1]
        elif line.startswith("#"):
            continue
        else:
            items.append((name, line))
    return items


async def run(items: list[tuple[str, str]], limit: int) -> list[dict]:
    if limit:
        items = items[:limit]
    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    async with httpx.AsyncClient() as client:
        results = []
        for i, (name, url) in enumerate(items):
            print(f"[{i+1}/{len(items)}] 测试 {name[:30]}")
            dec = await _decode_test(client, url, sem)
            # 解码成功后再补 ffprobe 拿帧率/码率
            if dec["ok"]:
                probed = await asyncio.to_thread(_ffprobe_streams, url)
                if probed.get("fps"):
                    dec["fps"] = probed["fps"]
                if probed.get("bitrate"):
                    dec["bitrate"] = probed["bitrate"]
            dec["name"] = name
            dec["url"] = url
            results.append(dec)
    return results


def _fmt(r: dict) -> str:
    if r["ok"]:
        res = f"{r['width']}x{r['height']}"
        code = r.get("codec", "")
        fps = r.get("fps", "")
        bit = r.get("bitrate", "")
        return f"✅ {res} {code} {fps}fps {bit}"
    return f"❌ {r.get('error', 'fail')}"


def main():
    limit = 0
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    items = _load_curated_channels()
    print(f"共 {len(items)} 个源, 真实解码测试 (每个拉流 {DECODE_SECONDS}s)...\n")
    results = asyncio.run(run(items, limit))

    ok = [r for r in results if r["ok"]]
    print("\n" + "=" * 70)
    print(f"解码成功 {len(ok)}/{len(results)} 个源\n")
    for r in sorted(ok, key=lambda x: -(x["width"] * x["height"])):
        print(f"  {r['name'][:28]:<28} {_fmt(r)}")
    # 保存 JSON
    OUT.mkdir(parents=True, exist_ok=True)
    OUT.joinpath("decode_test.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n报告已保存: {OUT}\\decode_test.json")


if __name__ == "__main__":
    main()

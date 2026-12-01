# -*- coding: utf-8 -*-
"""Local smart-HLS proxy so the browser can play cross-origin live sources.

Why: tv_ui.html opened via file:// can't fetch third-party HTTP HLS streams
(their servers send no Access-Control-Allow-Origin, so the browser's CORS
policy blocks Hls.js -> "信号中断" even though the source is alive). Serving the
page + all streams from the same origin via this proxy removes CORS entirely.

Usage:
    python tools/proxy_server.py            # http://127.0.0.1:8321/
    python tools/proxy_server.py --port 9000

Open http://127.0.0.1:8321/ in the browser (NOT the file directly).
Every stream URL is routed through /proxy?u=<origin>; for HLS playlists the
segment / sub-playlist / key URIs are rewritten to go through the proxy too,
so Hls.js stays same-origin end to end.
"""
from __future__ import annotations

import argparse
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urljoin

import httpx

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "tv_ui.html"
HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                   "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"),
}

_URI_RE = re.compile(r'URI="([^"]+)"')


def _is_hls(data: bytes) -> bool:
    head = data[:2048].decode("utf-8", "replace")
    return head.lstrip().startswith("#EXTM3U") or "#EXTINF" in head or "#EXT-X-" in head


def _proxy_path(u: str) -> str:
    return "/proxy?u=" + quote(u, safe="")


def _rewrite_playlist(text: str, base_url: str) -> str:
    out = []
    for line in text.splitlines():
        s = line.strip()
        if not s:
            out.append(line)
            continue
        if s.startswith("#"):
            out.append(_URI_RE.sub(
                lambda m: 'URI="%s"' % _proxy_path(urljoin(base_url, m.group(1))), line))
        else:
            out.append(_proxy_path(urljoin(base_url, s)))
    return "\r\n".join(out)


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)
        self.wfile.flush()
    def _send_stream(self, code: int, ctype: str, first: bytes, it) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()

        def w(b: bytes) -> None:
            if not b:
                return
            self.wfile.write(("%x\r\n" % len(b)).encode() + b + b"\r\n")
            self.wfile.flush()

        w(first)
        for chunk in it:
            w(chunk)
        self.wfile.write(b"0\r\n\r\n")
        self.wfile.flush()

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path, _, query = self.path.partition("?")
        try:
            if path in ("/", "/index.html", "/tv_ui.html"):
                self._send(200, HTML.read_bytes(), "text/html; charset=utf-8")
            elif path == "/proxy":
                self._proxy(query)
            else:
                self._send(404, b"not found", "text/plain")
        except Exception as e:  # noqa: BLE001
            try:
                self._send(502, ("proxy error: %s" % e).encode("utf-8"), "text/plain")
            except Exception:  # noqa: BLE001
                pass

    def _proxy(self, query: str) -> None:
        u = parse_qs(query).get("u", [""])[0]
        if not (u.startswith("http://") or u.startswith("https://")):
            self._send(400, b"bad url", "text/plain")
            return
        with httpx.Client(headers=HEADERS, follow_redirects=True, timeout=15.0) as c:
            with c.stream("GET", u) as r:
                if r.status_code != 200:
                    self._send(404, ("upstream HTTP %d" % r.status_code).encode(),
                               "text/plain")
                    return
                ctype = r.headers.get("content-type", "")
                it = r.iter_bytes(65536)  # single iterator: stream only once
                head = b""
                for chunk in it:
                    head += chunk
                    if len(head) >= 4096:
                        break
                if _is_hls(head):
                    rest = b""
                    for chunk in it:
                        rest += chunk
                    body = _rewrite_playlist((head + rest).decode("utf-8", "replace"),
                                              str(r.url))
                    self._send(200, body.encode("utf-8"),
                               "application/vnd.apple.mpegurl")
                else:
                    self._send_stream(200, ctype or "application/octet-stream",
                                      head, it)

    def log_message(self, fmt, *args) -> None:  # quieter logs
        print("[proxy] " + (fmt % args if args else fmt))


def main() -> None:
    ap = argparse.ArgumentParser(description="Local HLS proxy for the TV UI")
    ap.add_argument("--port", type=int, default=8321)
    ap.add_argument("--host", default="127.0.0.1")
    args = ap.parse_args()
    if not HTML.exists():
        raise SystemExit("找不到 %s" % HTML)
    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    url = "http://%s:%d/" % (args.host, args.port)
    print("=" * 56)
    print("TV UI 代理已启动, 用浏览器打开:  %s" % url)
    print("(不要直接双击 tv_ui.html, 要通过上面的网址打开, 流媒体才能播放)")
    print("Ctrl+C 停止")
    print("=" * 56)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n停止。")


if __name__ == "__main__":
    main()

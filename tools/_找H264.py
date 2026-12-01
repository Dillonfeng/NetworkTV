"""
myalicdn CCTV 源全部是 H.265 → Electron 黑屏
扫描之前探测过的海外 VPS 节点，找 H.264 独立源
"""
import urllib.request, ssl, concurrent.futures, time, json, re

ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

def fetch(url, size=16384):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Range': f'bytes=0-{size-1}'})
        with urllib.request.urlopen(req, timeout=8, context=ctx) as r:
            return r.read(size)
    except Exception as e:
        return None

def grab_m3u8(url):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=6, context=ctx) as r:
            body = r.read(2000).decode('utf-8', errors='replace')
            if '#EXTM3U' not in body:
                return None, None
            # 找第一个 .ts segment
            seg_match = re.search(r'^(?:https?://[^\n]+|[^#\n]+?)\.ts', body, re.MULTILINE)
            if seg_match:
                seg = seg_match.group(0)
                if not seg.startswith('http'):
                    # 相对路径，拼 base
                    base = url.rsplit('/', 1)[0] + '/'
                    seg = base + seg
                return body, seg
            return body, None
    except Exception as e:
        return None, None

def check_codec(data):
    """检查 NAL 类型"""
    if not data or len(data) < 100:
        return 'empty', 0, 0, 0
    h264 = 0; h265 = 0; aac = 0
    pos = 0
    while pos + 3 < len(data):
        if data[pos] == 0 and data[pos+1] == 0 and data[pos+2] == 1:
            t = data[pos+3] & 0x1F if pos+3 < len(data) else 0
            if t in [0x07, 0x08, 0x05, 0x01, 0x06]:
                h264 += 1
            elif t in [0x21, 0x22, 0x27, 0x28, 0x00]:
                h265 += 1
        if data[pos] == 0xFF and pos+1 < len(data) and 0xF0 <= data[pos+1] <= 0xFE:
            aac += 1
        pos += 1

    if h264 > 0 and h265 == 0:
        return 'H.264', h264, h265, aac
    if h265 > 0 and h264 == 0:
        return 'H.265', h264, h265, aac
    if h264 > 0 and h265 > 0:
        return 'MIX', h264, h265, aac
    return 'UNKNOWN', h264, h265, aac

# 候选 URL 池：之前探测过的 VPS 节点 + 重新生成 CCTV 全集
candidates = {
    'CCTV-1': [
        'http://173.208.234.146/live/cctv1.m3u8',
        'http://198.204.228.26/live/cctv1hd.m3u8',
        'http://192.151.150.154/live/cctv1hd.m3u8',
    ],
    'CCTV-2': [
        'http://173.208.234.146/live/cctv2.m3u8',
        'http://192.151.150.154/live/cctv2hd.m3u8',
        'http://104.152.209.49:8181/1080p/cctv2.m3u8',
    ],
    'CCTV-3': [
        'http://173.208.212.130:8181/720p/cctv3.m3u8',
        'http://192.151.150.154/live/cctv3hd.m3u8',
    ],
    'CCTV-4': [
        'http://107.150.60.122/live/cctv4hd.m3u8',
        'http://192.151.150.154/live/cctv4hd.m3u8',
    ],
    'CCTV-5': [
        'http://192.151.150.154/live/cctv5hd.m3u8',
        'http://120.76.248.139/live/bfgd/4200000064.m3u8',
    ],
    'CCTV-5+': [
        'http://173.208.234.146/live/cctv5p.m3u8',
        'http://192.151.150.154/live/cctv5p.m3u8',
        'http://120.76.248.139/live/bfgd/4200000246.m3u8',
    ],
    'CCTV-6': [
        'http://173.208.212.130:8181/720p/cctv6.m3u8',
        'http://198.204.228.26/live/cctv6hd.m3u8',
        'http://192.151.150.154/live/cctv6hd.m3u8',
    ],
    'CCTV-7': [
        'http://192.151.150.154/live/cctv7hd.m3u8',
        'http://173.208.212.130:8181/720p/cctv7.m3u8',
    ],
    'CCTV-8': [
        'http://173.208.234.146/live/cctv8.m3u8',
        'http://173.208.212.130:8181/720p/cctv8.m3u8',
        'http://192.151.150.154/live/cctv8hd.m3u8',
    ],
    'CCTV-9': [
        'http://192.151.150.154/live/cctv9hd.m3u8',
        'http://198.204.228.26/live/cctv9hd.m3u8',
        'https://xykt-fix.github.io/Y77.m3u8',
    ],
    'CCTV-10': [
        'http://173.208.234.146/live/cctv10.m3u8',
        'http://198.204.228.26/live/cctv10hd.m3u8',
        'https://cdn4.skygo.mn/live/disk1/CCTV-10/HLSv3-FTA/CCTV-10.m3u8',
    ],
    'CCTV-11': [
        'http://107.150.60.122/live/cctv11hd.m3u8',
        'http://173.208.234.146/live/cctv11.m3u8',
    ],
    'CCTV-12': [
        'http://173.208.234.146/live/cctv12.m3u8',
        'http://192.151.150.154/live/cctv12hd.m3u8',
    ],
    'CCTV-13': [
        'http://173.208.234.146/live/cctv13.m3u8',
        'http://192.151.150.154/live/cctv13hd.m3u8',
    ],
    'CCTV-14': [
        'http://173.208.212.130:8181/1080p/cctv14.m3u8',
        'http://192.151.150.154/live/cctv14hd.m3u8',
    ],
    'CCTV-15': [
        'http://173.208.212.130:8181/1080p/cctv15.m3u8',
        'http://198.204.228.26/live/cctv15hd.m3u8',
        'http://192.151.150.154/live/cctv15hd.m3u8',
    ],
    'CCTV-16': [
        'http://173.208.212.130:8181/720p/cctv16.m3u8',
        'http://192.151.150.154/live/cctv16hd.m3u8',
    ],
    'CCTV-17': [
        'http://198.204.228.26/live/cctv17hd.m3u8',
        'http://173.208.212.130:8181/720p/cctv17.m3u8',
        'http://192.151.150.154/live/cctv17hd.m3u8',
    ],
    'CCTV-4K': [
        'http://107.150.60.122/live/cctv4k.m3u8',
        'http://104.152.209.49:8181/720p/cctv4k.m3u8',
        'http://192.151.150.154/live/cctv4k.m3u8',
    ],
    'CCTV-8K': [
        'http://192.151.150.154/live/cctv8k.m3u8',
        'http://107.150.60.122/live/cctv8k.m3u8',
    ],
}

def probe(task):
    ch, url = task
    m3u8_body, seg_url = grab_m3u8(url)
    if m3u8_body is None:
        return ch, url, False, 'no_m3u8', None, None, None
    if seg_url is None:
        return ch, url, True, 'no_seg_in_m3u8', None, None, None
    data = fetch(seg_url)
    codec, h264, h265, aac = check_codec(data)
    return ch, url, True, codec, h264, h265, aac

tasks = [(ch, url) for ch, urls in candidates.items() for url in urls]
print(f'总探测: {len(tasks)}')

best = {}  # ch -> (codec, url, h264, h265)
with concurrent.futures.ThreadPoolExecutor(max_workers=15) as ex:
    for i, r in enumerate(ex.map(probe, tasks)):
        ch, url, ok, codec, h264, h265, aac = r
        if ok:
            # 优先 H.264，其次 unknown，最后 H.265
            score = 0 if codec == 'H.264' else (1 if codec == 'UNKNOWN' else (2 if codec == 'H.265' else 3))
            if ch not in best or score < best[ch][0]:
                best[ch] = (score, codec, url, h264, h265)
        tag = '✓' if ok else '✗'
        if ok and (codec == 'H.264' or h264 and not h265):
            tag = '✅'
        elif ok and codec == 'H.265':
            tag = '⚠️H265'
        print(f'{tag} [{ch:10s}] {codec:10s}  {url[:80]}')

print(f'\n\n=== 推荐替换方案 ===')
print(f'找到 H.264 独立源的频道:')
final = {}
for ch, (score, codec, url, h264, h265) in best.items():
    if score <= 1:  # H.264 或 UNKNOWN (UNKNOWN 可能也是 H.264，NAL 少)
        final[ch] = url
        print(f'  ✅ {ch:10s} {codec:10s} → {url}')
    else:
        print(f'  ⚠️  {ch:10s} {codec:10s} 没有 H.264 独立源，保留原 myalicdn')

# 保存
with open(r'E:\Home PC\NetworkTV\data\_cctv_h264.json', 'w', encoding='utf-8') as f:
    json.dump(final, f, ensure_ascii=False, indent=2)
print(f'\n保存到 data/_cctv_h264.json  ({len(final)} 条)')

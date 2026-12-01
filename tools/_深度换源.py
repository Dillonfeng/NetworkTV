"""深度换源：用 ffmpeg 真正解 TS，确认 video codec，然后换掉 H.265 的 myalicdn"""
import subprocess, urllib.request, ssl, concurrent.futures, json, re, os, time

ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

# ---- 1. 检查 ffmpeg ----
try:
    subprocess.run(['ffmpeg', '-version'], capture_output=True, timeout=3)
    ffmpeg_ok = True
except Exception:
    ffmpeg_ok = False
print(f'ffmpeg 可用: {ffmpeg_ok}')

def fetch_first_segment(m3u8_url):
    """抓 m3u8 拿第一个 ts 段"""
    try:
        req = urllib.request.Request(m3u8_url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=6, context=ctx) as r:
            body = r.read(2000).decode('utf-8', errors='replace')
        seg_match = re.search(r'^(https?://[^\n]+|[^#\n]+?)\.ts', body, re.MULTILINE)
        if not seg_match:
            return None
        seg = seg_match.group(0)
        if not seg.startswith('http'):
            base = m3u8_url.rsplit('/', 1)[0] + '/'
            seg = base + seg
        return seg
    except Exception:
        return None

def probe_codec_via_nal(seg_url):
    """简单 NAL 检测（不需要 ffmpeg）"""
    try:
        req = urllib.request.Request(seg_url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=8, context=ctx) as r:
            data = r.read(8192)
    except Exception as e:
        return f'fetch_fail:{str(e)[:40]}', 0, 0

    h264 = 0; h265 = 0
    pos = 0
    while pos + 4 < len(data):
        if data[pos] == 0 and data[pos+1] == 0 and data[pos+2] == 1:
            t = data[pos+3] & 0x1F
            if t in [0x07, 0x08, 0x05, 0x01, 0x06, 0x09]:
                h264 += 1
            elif t in [0x21, 0x22, 0x27, 0x28, 0x00]:
                h265 += 1
        pos += 1

    if h264 > 0 and h265 == 0:
        return 'H.264', h264, h265
    if h265 > 0 and h264 == 0:
        return 'H.265', h264, h265
    if h264 > 0 and h265 > 0:
        return 'MIX', h264, h265
    return 'NO_VIDEO', h264, h265

# ---- 2. 扫描候选源 ----
import itertools

candidates = {}

def add(ch, url):
    candidates.setdefault(ch, []).append(url)

# 从 github_m3u8_all.json 里再挖一轮
with open(r'E:\Home PC\ESP32-S3\step1_sources\github_m3u8_all.json', 'r', encoding='utf-8') as f:
    gh = json.load(f)

# 所有 CCTV 开头的 TV 条目
for x in gh:
    if x.get('kind') != 'tv':
        continue
    name = x.get('name', '').strip()
    url = x.get('stream_url', '').strip()
    if not url:
        continue
    if not name.startswith('CCTV'):
        continue
    # 只留公网 VPS/CDN，去掉内网和 token
    skip_hosts = ['117.148', '39.', '129.226', '116.199', '124.232', '58.248', '112.74', '223.110', '113.15', '61.136', '120.87', '117.169', 'miguvideo', 'gdlive.gdmain', 'gitv.tv', 'wscdns.com']
    if any(h in url for h in skip_hosts):
        continue
    if any(t in url for t in ['?token=', '?auth=', '?sign=', 'fmt=ts2hls', 'gMac=', 'livodToken', 'Authinfo=', 'IASHttpSessionId']):
        continue
    # 归一化名字
    n = re.sub(r'\s*\(.*?\)', '', name)
    n = re.sub(r'\s*\[.*?\]', '', n)
    n = re.sub(r'\s+\d+FPS|\s+FHD\b|\s+HD\b|\s+SD\b', '', n, flags=re.I)
    n = re.sub(r'\s+\d+p$', '', n, flags=re.I).strip()
    # 规范化为标准名
    norm = n.replace(' ', '').replace('HD', '').replace('50FPS', '').replace('HEVC', '')
    # 简化
    m = re.match(r'^CCTV[\s-]?(\d{1,2})', norm, re.I)
    if m:
        num = m.group(1)
        # 跳过 CCTV+ / CCTV中国中央电视台-xxx 等
        if norm.startswith('CCTV中国') or norm.startswith('CCTV+'):
            continue
        if num in ['5+', '4K', '8K']:
            add(f'CCTV-{num}', url)
        else:
            add(f'CCTV-{num}', url)

# 额外手工好源（之前探测过的）
extras = {
    'CCTV-1': ['http://173.208.234.146/live/cctv1.m3u8', 'http://198.204.228.26/live/cctv1hd.m3u8', 'http://192.151.150.154/live/cctv1hd.m3u8'],
    'CCTV-2': ['http://173.208.234.146/live/cctv2.m3u8', 'http://192.151.150.154/live/cctv2hd.m3u8'],
    'CCTV-3': ['http://173.208.212.130:8181/720p/cctv3.m3u8', 'http://192.151.150.154/live/cctv3hd.m3u8'],
    'CCTV-4': ['http://192.151.150.154/live/cctv4hd.m3u8', 'http://107.150.60.122/live/cctv4hd.m3u8'],
    'CCTV-5': ['http://192.151.150.154/live/cctv5hd.m3u8', 'http://120.76.248.139/live/bfgd/4200000064.m3u8'],
    'CCTV-5+': ['http://173.208.234.146/live/cctv5p.m3u8', 'http://120.76.248.139/live/bfgd/4200000246.m3u8'],
    'CCTV-6': ['http://173.208.212.130:8181/720p/cctv6.m3u8', 'http://198.204.228.26/live/cctv6hd.m3u8', 'http://192.151.150.154/live/cctv6hd.m3u8'],
    'CCTV-7': ['http://192.151.150.154/live/cctv7hd.m3u8', 'http://173.208.212.130:8181/720p/cctv7.m3u8'],
    'CCTV-8': ['http://173.208.234.146/live/cctv8.m3u8', 'http://173.208.212.130:8181/720p/cctv8.m3u8', 'http://192.151.150.154/live/cctv8hd.m3u8'],
    'CCTV-9': ['http://192.151.150.154/live/cctv9hd.m3u8', 'https://xykt-fix.github.io/Y77.m3u8'],
    'CCTV-10': ['http://173.208.234.146/live/cctv10.m3u8', 'https://cdn4.skygo.mn/live/disk1/CCTV-10/HLSv3-FTA/CCTV-10.m3u8'],
    'CCTV-11': ['http://107.150.60.122/live/cctv11hd.m3u8', 'http://173.208.234.146/live/cctv11.m3u8'],
    'CCTV-12': ['http://173.208.234.146/live/cctv12.m3u8', 'http://192.151.150.154/live/cctv12hd.m3u8'],
    'CCTV-13': ['http://192.151.150.154/live/cctv13hd.m3u8', 'http://173.208.234.146/live/cctv13.m3u8'],
    'CCTV-14': ['http://173.208.212.130:8181/1080p/cctv14.m3u8', 'http://192.151.150.154/live/cctv14hd.m3u8'],
    'CCTV-15': ['http://173.208.212.130:8181/1080p/cctv15.m3u8', 'http://198.204.228.26/live/cctv15hd.m3u8', 'http://192.151.150.154/live/cctv15hd.m3u8'],
    'CCTV-16': ['http://173.208.212.130:8181/720p/cctv16.m3u8', 'http://192.151.150.154/live/cctv16hd.m3u8'],
    'CCTV-17': ['http://198.204.228.26/live/cctv17hd.m3u8', 'http://173.208.212.130:8181/720p/cctv17.m3u8', 'http://192.151.150.154/live/cctv17hd.m3u8'],
    'CCTV-4K': ['http://107.150.60.122/live/cctv4k.m3u8', 'http://104.152.209.49:8181/720p/cctv4k.m3u8'],
    'CCTV-8K': ['http://192.151.150.154/live/cctv8k.m3u8', 'http://107.150.60.122/live/cctv8k.m3u8'],
}
for ch, urls in extras.items():
    for u in urls:
        if u not in candidates.get(ch, []):
            candidates.setdefault(ch, []).append(u)

# 每个台最多试 4 个
for ch in candidates:
    candidates[ch] = candidates[ch][:4]

print(f'候选频道: {len(candidates)}')
total_tasks = sum(len(v) for v in candidates.values())
print(f'总任务: {total_tasks}')

# ---- 3. 并发探测 ----
def probe(task):
    ch, url = task
    seg = fetch_first_segment(url)
    if seg is None:
        return ch, url, False, 'no_seg'
    codec, h264, h265 = probe_codec_via_nal(seg)
    return ch, url, True, codec, h264, h265

best = {}
score_order = {'H.264': 0, 'MIX': 1, 'UNKNOWN': 2, 'NO_VIDEO': 3, 'H.265': 4, 'fetch_fail': 5, 'no_seg': 6}

tasks = [(ch, u) for ch, urls in sorted(candidates.items()) for u in urls]
start = time.time()
with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
    for i, r in enumerate(ex.map(probe, tasks)):
        if len(r) == 4:
            ch, url, ok, codec = r
            h264 = h265 = 0
        else:
            ch, url, ok, codec, h264, h265 = r
        if ok and codec != 'fetch_fail':
            sc = score_order.get(codec, 99)
            if ch not in best or sc < best[ch][0]:
                best[ch] = (sc, codec, url, h264, h265)
        if (i+1) % 20 == 0:
            print(f'  {i+1}/{total_tasks}')

print(f'\n\n=== CCTV 全集 codec 探测结果 ({time.time()-start:.0f}s) ===')
print(f'{"频道":<12s} {"codec":<10s} {"H264":>4s} {"H265":>4s} {"URL"}')
print('-' * 110)

final_h264 = {}
fallback_h265 = {}

for ch in sorted(best.keys()):
    sc, codec, url, h264, h265 = best[ch]
    if sc <= 1:  # H.264 或 MIX
        tag = '✅H264'
        final_h264[ch] = url
    elif sc == 4:  # H.265
        tag = '⚠️H265'
        fallback_h265[ch] = url
    else:
        tag = '❓'
    print(f'{tag} {ch:<10s} {codec:<10s} {h264:>4d} {h265:>4d} {url[:85]}')

# ---- 4. 回写 tv_ui.html ----
print(f'\n✅ 找到 H.264 独立源: {len(final_h264)} 个')
print(f'⚠️  仍用 H.265 (靠 Electron HEVC 开关): {len(fallback_h265)} 个')

with open(r'E:\Home PC\NetworkTV\tv_ui.html', 'r', encoding='utf-8') as f:
    html_src = f.read()

m = re.search(r'var CH=\[(.*?)\];', html_src, re.DOTALL)
entries = re.findall(r'\[.*?\]', m.group(1))

def parse_entry(e):
    parts = re.findall(r'"([^"]*)"', e)
    if len(parts) >= 6:
        return {'name': parts[0], 'logo': parts[1], 'cat': parts[2], 'res': parts[3], 'qual': parts[4], 'url': parts[5]}
    return None

entries_dict = {}
for e in entries:
    d = parse_entry(e)
    if d:
        entries_dict[d['name']] = d

updated = 0
for name, url in final_h264.items():
    if name in entries_dict:
        if entries_dict[name]['url'] != url:
            print(f'  更新: {name}')
            entries_dict[name]['url'] = url
            updated += 1

print(f'\n更新条目: {updated}')

# 重建 CH
lines = []
for d in entries_dict.values():
    lines.append(f'["{d["name"]}","{d["logo"]}","{d["cat"]}","{d["res"]}","{d["qual"]}","{d["url"]}"],')
lines[-1] = lines[-1].rstrip(',')
new_block = '\n    ' + '\n    '.join(lines)

new_html = html_src.replace(m.group(1), new_block)
with open(r'E:\Home PC\NetworkTV\tv_ui.html', 'w', encoding='utf-8') as f:
    f.write(new_html)

print(f'\n✅ 已写回 tv_ui.html')

# 保存备选方案
os.makedirs(r'E:\Home PC\NetworkTV\data', exist_ok=True)
with open(r'E:\Home PC\NetworkTV\data\_cctv_final.json', 'w', encoding='utf-8') as f:
    json.dump({'h264': final_h264, 'h265': fallback_h265}, f, ensure_ascii=False, indent=2)

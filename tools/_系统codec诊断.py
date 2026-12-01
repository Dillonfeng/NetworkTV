"""
系统级诊断：全量 571 台的 video codec + 系统硬解能力
目标：一次性搞清所有黑屏频道的真正原因
"""
import re, json, urllib.request, ssl, concurrent.futures, time, subprocess, struct, collections, os

ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

# ---- Part A: 系统信息 ----
print('='*70)
print('【A. 系统硬解能力】')
print('='*70)

# 显卡
try:
    out = subprocess.run(['wmic', 'path', 'win32_VideoController', 'get', 'Name'], 
                          capture_output=True, text=True, timeout=10).stdout
    print(f'显卡: {[l.strip() for l in out.strip().split(chr(10)) if l.strip() and "Name" not in l][:3]}')
except Exception as e:
    print(f'显卡查询失败: {e}')

# HEVC 系统扩展
try:
    import winreg
    key = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, 
        r'SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\Packages')
    hevc_installed = False
    i = 0
    while True:
        try:
            name = winreg.EnumKey(key, i)
            if 'HEVC' in name or 'hevc' in name or 'h265' in name.lower():
                hevc_installed = True
                print(f'HEVC 系统包: {name}')
            i += 1
        except OSError:
            break
    if not hevc_installed:
        print('⚠️  HEVC 扩展包未在注册表中发现（可能未安装）')
except Exception as e:
    print(f'HEVC 检查: {e}')

# ---- Part B: 抓取全量 CH ----
with open(r'E:\Home PC\NetworkTV\tv_ui.html', 'r', encoding='utf-8') as f:
    html = f.read()

m = re.search(r'var CH=\[(.*?)\];', html, re.DOTALL)
entries = re.findall(r'\[.*?\]', m.group(1))
all_channels = []
for e in entries:
    parts = re.findall(r'"([^"]*)"', e)
    if len(parts) >= 6:
        all_channels.append({'name': parts[0], 'cat': parts[2], 'url': parts[5]})
print(f'\n总频道数: {len(all_channels)}')

# ---- Part C: TS codec 检测 ----
def fetch(url, size=20480):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=8, context=ctx) as r:
            return r.read(size)
    except Exception:
        return None

def grab_first_ts(m3u8_url):
    """抓 m3u8 里第一个 ts segment"""
    data = fetch(m3u8_url, 3000)
    if not data or b'#EXTM3U' not in data[:500]:
        return None, None
    text = data.decode('utf-8', errors='replace')
    # variant m3u8？找带宽行后面跟的子 m3u8
    lines = text.split('\n')
    sub_m3u8 = None
    for i, l in enumerate(lines):
        if '#EXT-X-STREAM-INF' in l:
            for j in range(i+1, min(i+3, len(lines))):
                if lines[j].strip() and not lines[j].startswith('#'):
                    sub_m3u8 = lines[j].strip()
                    break
            break
    if sub_m3u8:
        if not sub_m3u8.startswith('http'):
            base = m3u8_url.rsplit('/', 1)[0] + '/'
            sub_m3u8 = base + sub_m3u8
        data = fetch(sub_m3u8, 3000)
        if not data or b'#EXTM3U' not in data[:500]:
            return m3u8_url, None
        text = data.decode('utf-8', errors='replace')
        m3u8_url = sub_m3u8

    # 普通 m3u8，找第一个 ts
    for l in text.split('\n'):
        l = l.strip()
        if not l or l.startswith('#'):
            continue
        if l.endswith('.ts') or 'fmp4' in l or '.m4s' in l:
            seg = l
            if not seg.startswith('http'):
                base = m3u8_url.rsplit('/', 1)[0] + '/'
                seg = base + seg
            return m3u8_url, seg
    return m3u8_url, None

def analyze_ts(data):
    """解析 TS 头部看 PMT stream types"""
    if not data or len(data) < 500:
        return 'empty', 0, 0, 0, 0
    
    # TS stream types 映射（ISO/IEC 13818-1）
    STREAM_TYPE = {
        0x01: 'MPEG1_Video',
        0x02: 'MPEG2_Video',
        0x1B: 'H264_AVC',
        0x24: 'H265_HEVC',
        0x03: 'MP3',
        0x04: 'MP3',
        0x0F: 'AAC',
        0x11: 'LATM_AAC',
        0x06: 'subtitle',
        0x05: 'Private',
        0x0B: 'Private',
    }
    
    # 遍历 TS 包（188 bytes each），找 PMT（PID 里有 PCR 标记）
    # 简化：先收集所有 PAT 的 program
    programs = {}  # program_number -> pmt_pid
    pmt_data = {}  # pmt_pid -> payload data
    
    pos = 0
    while pos + 188 <= len(data):
        if data[pos] != 0x47:
            pos += 1
            continue
        
        tii = (data[pos+1] & 0x40) >> 6
        pid = ((data[pos+1] & 0x1F) << 8) | data[pos+2]
        afc = (data[pos+3] & 0x30) >> 4
        
        payload_start = pos + 4
        if afc >= 2:
            af_len = data[pos+4]
            payload_start += 1 + af_len
        
        # PAT (PID=0)
        if pid == 0 and payload_start < len(data):
            pointer_field = data[payload_start]
            pi = payload_start + 1 + pointer_field
            if pi + 9 < len(data) and data[pi] == 0x00:  # PAT table_id
                section_len = ((data[pi+1] & 0x0F) << 8) | data[pi+2]
                num_programs = section_len // 4
                for k in range(num_programs):
                    off = pi + 8 + k*4
                    if off + 4 > len(data):
                        break
                    pn = (data[off] << 8) | data[off+1]
                    pmt_pid = ((data[off+2] & 0x1F) << 8) | data[off+3]
                    if pn != 0:
                        programs[pn] = pmt_pid
        
        # PMT
        if pid in programs.values() and payload_start < len(data):
            payload = data[payload_start:]
            pmt_data[pid] = payload[:200]
        
        pos += 188
    
    # 解析 PMT 看 stream types
    video_codecs = []
    audio_codecs = []
    unknown = 0
    
    for pmt_pid, payload in pmt_data.items():
        if len(payload) < 12:
            continue
        # 跳过 table header (12 bytes)
        idx = 12
        while idx + 5 < len(payload):
            st = payload[idx]
            es_pid = ((payload[idx+1] & 0x1F) << 8) | payload[idx+2]
            info_len = ((payload[idx+3] & 0x0F) << 8) | payload[idx+4]
            
            name = STREAM_TYPE.get(st, f'0x{st:02x}')
            if 'Video' in name or st in [0x1B, 0x24]:
                video_codecs.append(name)
            elif 'Audio' in name or st in [0x03, 0x04, 0x0F, 0x11]:
                audio_codecs.append(name)
            elif st not in STREAM_TYPE:
                unknown += 1
            
            idx += 5 + info_len
            if idx >= len(payload):
                break
    
    h264 = video_codecs.count('H264_AVC')
    h265 = video_codecs.count('H265_HEVC')
    h262 = video_codecs.count('MPEG2_Video')
    
    # 也扫 NAL（作为兜底）
    if not video_codecs:
        nal_h264 = nal_h265 = 0
        p = 0
        while p + 4 < len(data):
            if data[p] == 0 and data[p+1] == 0 and data[p+2] == 1:
                t = data[p+3] & 0x1F
                if t in [0x07, 0x08, 0x05, 0x01, 0x06]: nal_h264 += 1
                elif t in [0x21, 0x22, 0x27, 0x28, 0x00]: nal_h265 += 1
            p += 1
        if nal_h264: h264 = nal_h264
        if nal_h265: h265 = nal_h265
    
    if h264 > 0 and h265 == 0: codec = 'H.264'
    elif h265 > 0 and h264 == 0: codec = 'H.265'
    elif h264 > 0 and h265 > 0: codec = 'MIX'
    elif h262 > 0: codec = 'MPEG2'
    elif video_codecs: codec = video_codecs[0]
    elif not video_codecs and audio_codecs and not h264 and not h265: codec = 'AUDIO_ONLY'
    else: codec = 'UNKNOWN'
    
    return codec, h264, h265, audio_codecs, unknown

# ---- Part D: 批量探测 ----
def probe(task):
    ch = task
    m3u8_url, ts_url = grab_first_ts(ch['url'])
    data = fetch(ch['url'], 3000)
    if ts_url is None:
        seg_data = None
        struct_info = 'no_ts'
    else:
        seg_data = fetch(ts_url, 10240)
        struct_info = 'OK'
    codec, h264, h265, audio, unknown = analyze_ts(seg_data)
    # 也看 m3u8 是否有 EXT-X-MAP (fMP4)
    m3u8_has_map = False
    if data and b'#EXT-X-MAP' in data:
        m3u8_has_map = True
    return ch['name'], ch['cat'], codec, h264, h265, audio, m3u8_has_map, struct_info, ch['url']

print(f'\n{"="*70}')
print(f'【D. 批量 codec 探测 {len(all_channels)} 台】')
print(f'{"="*70}')

start = time.time()
results = []
tasks = all_channels

with concurrent.futures.ThreadPoolExecutor(max_workers=25) as ex:
    for i, r in enumerate(ex.map(probe, tasks)):
        results.append(r)
        if (i+1) % 100 == 0:
            elapsed = time.time() - start
            print(f'  {i+1}/{len(tasks)} ({elapsed:.0f}s)')

# ---- Part E: 分类汇总 ----
codec_counter = collections.Counter()
cat_by_codec = collections.defaultdict(list)

for name, cat, codec, h264, h265, audio, has_map, struct, url in results:
    codec_counter[codec] += 1
    cat_by_codec[codec].append((name, cat, url[:70]))

print(f'\n{"="*70}')
print(f'【E. codec 分布】 ({time.time()-start:.0f}s)')
print(f'{"="*70}')
for codec, cnt in codec_counter.most_common():
    print(f'  {codec:12s}: {cnt:4d}')

# 重点：可能黑屏的台
print(f'\n{"="*70}')
print(f'【F. 可能黑屏的频道清单】')
print(f'{"="*70}')

problem_codecs = ['H.265', 'MPEG2', 'MIX', 'UNKNOWN', 'AUDIO_ONLY', 'empty', 'no_ts']
for codec in problem_codecs:
    chans = cat_by_codec.get(codec, [])
    if not chans:
        continue
    print(f'\n  [{codec}] × {len(chans)} 台:')
    for name, cat, url in chans[:8]:
        print(f'    {name:25s} {cat:12s} {url}')
    if len(chans) > 8:
        print(f'    ... 还有 {len(chans)-8} 个')

# 好源
print(f'\n  [H.264] × {codec_counter.get("H.264", 0)} 台 ← Electron 肯定能解')
print(f'  [H.265] × {codec_counter.get("H.265", 0)} 台 ← 黑屏主因！')

# 保存
os.makedirs(r'E:\Home PC\NetworkTV\data', exist_ok=True)
out = []
for name, cat, codec, h264, h265, audio, has_map, struct, url in results:
    out.append({'name': name, 'cat': cat, 'codec': codec, 'h264': h264, 'h265': h265, 'audio': audio, 'has_map': has_map, 'struct': struct, 'url': url})
with open(r'E:\Home PC\NetworkTV\data\_codec_report.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print(f'\n完整报告: data/_codec_report.json')

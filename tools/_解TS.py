"""解 TS 头部 codec，确认 myalicdn 源是 H.264 还是 H.265/有视频没"""
import urllib.request, ssl, struct, subprocess

ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

def grab(url, size=8192):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Range': f'bytes=0-{size-1}'})
        with urllib.request.urlopen(req, timeout=10, context=ctx) as r:
            return r.read(size)
    except Exception as e:
        return None

def parse_pids(data):
    pids = set()
    pos = 0
    while pos + 188 <= len(data):
        if data[pos] == 0x47:
            pid = ((data[pos+1] & 0x1F) << 8) | data[pos+2]
            pids.add(pid)
        pos += 188
    return sorted(pids)

def has_video_stream(data):
    """检查 TS payload 里有没有 video stream type (H.264=0x1b, H.265=0x24)"""
    # 这需要解析 PAT->PMT，太复杂，简化一下：
    # 看 TS 里 payload 字节有没有 NAL 起始码 00 00 01
    # 视频流的 TS payload 会有很多 00 00 01 00 / 00 00 01 65 等
    h264_count = 0
    h265_count = 0
    aac_count = 0
    pos = 0
    while pos + 3 < len(data):
        if data[pos] == 0 and data[pos+1] == 0 and data[pos+2] == 1:
            nalu_type = data[pos+3] & 0x1F if pos+3 < len(data) else 0
            if nalu_type in [0x07, 0x08, 0x05, 0x01, 0x06]:  # H.264 NAL
                h264_count += 1
            elif nalu_type in [0x21, 0x22, 0x27, 0x28, 0x00]:  # H.265 NAL
                h265_count += 1
        if data[pos] == 0xFF and data[pos+1] >= 0xF0 and data[pos+1] < 0xFF:  # AAC ADTS
            aac_count += 1
        pos += 1
    return h264_count, h265_count, aac_count

def test_channel(name, seg_url):
    print(f'\n=== {name} ===')
    print(f'URL: {seg_url[:100]}')
    data = grab(seg_url, 16384)
    if data is None:
        print('  GRAB FAILED')
        return
    print(f'  bytes: {len(data)}')
    pids = parse_pids(data)
    print(f'  PIDs: {pids}')
    h264, h265, aac = has_video_stream(data)
    print(f'  H.264 NALs: {h264}')
    print(f'  H.265 NALs: {h265}')
    print(f'  AAC ADTS:   {aac}')
    if h264 == 0 and h265 == 0 and aac > 0:
        print(f'  ⚠️ 纯音频！只有 AAC 没有视频！')
    elif h264 > 0:
        print(f'  ✅ 有 H.264 视频')
    elif h265 > 0:
        print(f'  ⚠️ 有 H.265 (HEVC) 视频 —— Electron/Chromium 可能不支持硬解')
    else:
        print(f'  ❓ 未知')

# myalicdn CCTV-1-17 里抽几个
test_channel('CCTV-1 (myalicdn)', 'https://piccpndali.v.myalicdn.com/audio/cctv1_audio/1795163139_14961796.ts')
test_channel('CCTV-8 (myalicdn)', 'https://piccpndali.v.myalicdn.com/audio/cctv8_audio/1795163129_14954000.ts')
test_channel('CCTV-5 (myalicdn)', 'https://piccpndali.v.myalicdn.com/audio/cctv5_audio/1795163137_14951875.ts')

# 对比：好的源
test_channel('湖南卫视 (VPS)', 'http://192.151.150.154/live/hnws/segment_6812.ts')
test_channel('CCTV-4K (VPS)', 'http://107.150.60.122/live/cctv4k/segment_6545.ts')
test_channel('CCTV-8K (VPS)', 'http://192.151.150.154/live/cctv8k/segment_6547.ts')

# 也看 bfgd 源
test_channel('CCTV-5 (bfgd)', 'http://120.76.248.139/live/bfgd/4200000064.m3u8')  # 这个要解析内层 seg

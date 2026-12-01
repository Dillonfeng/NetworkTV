# -*- coding: utf-8 -*-
"""One-shot: regenerate CH / CAMS / CATS in tv_ui.html from the real out/*.m3u."""
import re, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tvsource.m3u import parse_m3u

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # project root
M3U = os.path.join(HERE, 'out')
HTML = os.path.join(HERE, 'tv_ui.html')

GROUP_MAP = {
    'General': '综合', 'News': '新闻', 'Movies': '影视', 'Classic': '影视',
    'Entertainment': '综艺', 'Sports': '体育', 'Culture': '文化',
    'Documentary': '纪录', 'Education': '教育', 'Lifestyle': '生活',
    'Kids': '少儿', 'Music': '音乐', 'Business': '财经', 'Religious': '宗教',
    'Travel': '旅游', 'TV': '地方台', 'Undefined': '其他',
    '华语电视': '华语电视',
}
CAT_ORDER = ['综合', '新闻', '影视', '综艺', '体育', '文化', '纪录',
             '教育', '生活', '少儿', '音乐', '财经', '地方台', '旅游', '宗教',
             '海外华语', '华语电视', '其他']

_QUAL_TOKENS = ['4K', '8K', '2160p', '1080p', '1080i', '720p', '576p',
                '576i', '540p', '480p', '404p', '600p', 'SD', 'HD', 'FHD']


def clean_name(n):
    n = (n or '').replace('未验证', '')
    n = re.sub(r'\s*\d+(\.\d+)?Mbps', '', n)
    n = re.sub(r'\s*\d{3,4}x\d{3,4}', '', n)
    for t in _QUAL_TOKENS:
        n = re.sub(r'\s+' + re.escape(t) + r'(?![A-Za-z])', '', n)
    n = re.sub(r'\s*\[[^\]]*\]', '', n)          # [Not 24/7] [Geo-blocked] ...
    n = re.sub(r'\s*\(备选\d*\)', '', n)          # (备选1)
    n = re.sub(r'\s*\(\d{3,4}[pi]?\)', '', n)    # (1080p) (720p) (576i) ...
    n = re.sub(r'\s{2,}', ' ', n).strip()
    return n or '(未命名)'


def bucket(quality):
    q = (quality or '').upper()
    if q in ('8K', '4K') or '2160' in q:
        return '4K'
    if q in ('1080P', '720P', 'FHD', 'HD'):
        return 'HD'
    return 'SD'


def jstr(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


def read_m3u(fname):
    with io.open(os.path.join(M3U, fname), encoding='utf-8') as f:
        return f.read()


def main():
    # --- 精选: 122 channels ---
    chans = parse_m3u(read_m3u('精选.m3u'), '精选')
    present = set()
    rows = []
    seen_urls = set()
    for c in chans:
        v = c.variants[0]
        cat = GROUP_MAP.get(c.group, '其他')
        present.add(cat)
        rows.append([clean_name(c.name), c.logo or '', cat, v.quality, bucket(v.quality), v.url])
        seen_urls.add(v.url)
    # --- 海外华语 (zho): 探测后可播的新增源 ---
    hww = []
    hw_file = os.path.join(M3U, '海外.m3u')
    if os.path.exists(hw_file):
        seen_keys = set()
        for c in parse_m3u(read_m3u('海外.m3u'), '海外'):
            v = c.variants[0]
            if v.url in seen_urls:
                continue
            k = (c.tvg_id or c.name).split('@')[0]
            if k in seen_keys:
                continue
            seen_keys.add(k)
            seen_urls.add(v.url)
            hww.append([clean_name(c.name), c.logo or '', '海外华语',
                        v.quality, bucket(v.quality), v.url])
        if hww:
            present.add('海外华语')
            rows += hww
    # --- 华语电视 (华语.m3u): 从 github_m3u8_all.json 实测可播的中文频道 ---
    hyw = []
    hy_file = os.path.join(M3U, '华语.m3u')
    if os.path.exists(hy_file):
        seen_keys2 = set()
        for c in parse_m3u(read_m3u('华语.m3u'), '华语'):
            v = c.variants[0]
            if v.url in seen_urls:
                continue
            k = (c.tvg_id or c.name).split('@')[0]
            if k in seen_keys2:
                continue
            seen_keys2.add(k)
            seen_urls.add(v.url)
            hyw.append([clean_name(c.name), c.logo or '', '华语电视',
                        v.quality, bucket(v.quality), v.url])
        if hyw:
            present.add('华语电视')
            rows += hyw
    # keep original order
    cat_labels = [l for l in CAT_ORDER if l in present] + \
                 [l for l in present if l not in CAT_ORDER]

    # --- 监控 + 国内监控: 13 cams ---
    cam_rows = []
    for fname in ('国内监控.m3u', '监控.m3u'):
        for c in parse_m3u(read_m3u(fname), fname):
            v = c.variants[0]
            cam_rows.append([clean_name(c.name), v.url, 'HD' if v.quality in ('1080P', '720P', 'FHD') else 'SD'])

    # --- build JS ---
    cats_js = "var CATS=[['All','全部']" + \
              "".join([",['%s','%s']" % (l, l) for l in cat_labels]) + "];"
    ch_js = "var CH=[\n" + "\n".join(
        "[" + ",".join(jstr(x) for x in r) + "]," for r in rows) + "\n];"
    cam_js = "var CAMS=[\n" + "\n".join(
        "[" + ",".join(jstr(x) for x in r) + "]," for r in cam_rows) + "\n];"

    html = io.open(HTML, encoding='utf-8').read()
    html = re.sub(r'var CATS=\[.*?\];', lambda m: cats_js, html, count=1)
    html = re.sub(r'var CH=\[.*?\n\];', lambda m: ch_js, html, count=1, flags=re.S)
    html = re.sub(r'var CAMS=\[.*?\n\];', lambda m: cam_js, html, count=1, flags=re.S)
    io.open(HTML, 'w', encoding='utf-8').write(html)

    print("channels (精选):", len(rows) - len(hww) - len(hyw))
    print("channels (海外华语 新增):", len(hww))
    print("channels (华语电视 新增):", len(hyw))
    print("CH 合计:", len(rows))
    print("cams (监控+国内):", len(cam_rows))
    print("categories:", len(cat_labels), "→", " ".join(cat_labels))
    from collections import Counter
    for k, n in Counter(r[2] for r in rows).most_common():
        print("   %-8s %d" % (k, n))


if __name__ == '__main__':
    main()

"""
把 331 个 empty 的台拿出来分清楚：
- bfgd 嵌套 m3u8（能救）
- VPS 死了（救不了）
- 其他（能救的 URL 问题）
"""
import json, urllib.request, ssl, concurrent.futures, time, collections, re

ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

def fetch(url, size=4000):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
        with urllib.request.urlopen(req, timeout=10, context=ctx) as r:
            return r.status, r.read(size).decode('utf-8', errors='replace')
    except urllib.error.HTTPError as e:
        return e.code, str(e)[:80]
    except Exception as e:
        return None, str(e)[:60]

# 加载完整报告
with open(r'E:\Home PC\NetworkTV\data\_codec_report.json', 'r', encoding='utf-8') as f:
    report = json.load(f)

# 只看 empty
empties = [r for r in report if r['struct'] == 'no_ts']
print(f'empty 频道数: {len(empties)}')

# 按域名聚合
by_domain = collections.defaultdict(list)
for r in empties:
    url = r['url']
    m = re.match(r'https?://([^/]+)', url)
    if m:
        by_domain[m.group(1)].append(r['name'])

print(f'\n按域名分布（前 20）:')
for domain, names in sorted(by_domain.items(), key=lambda x: -len(x[1]))[:20]:
    print(f'  {domain:45s} × {len(names):3d}  {names[:3]}')

# 抽样测试每个主要域名，看真实返回
print(f'\n=== 抽样探测 empty 源的真实 m3u8 内容 ===')
def probe(task):
    name, url = task
    st, body = fetch(url)
    if body is None:
        return name, url, st, 'fetch_fail', ''
    if st == 200 and '#EXTM3U' in body[:500]:
        # 看嵌套了几层
        nested = body.count('.m3u8')
        has_ts = '.ts' in body or '.fmp4' in body.lower() or '.m4s' in body.lower()
        return name, url, st, 'OK_m3u8', f'nested={nested} has_ts={has_ts}'
    return name, url, st, 'no_m3u8', body[:100]

tasks = []
for r in empties:
    domain = re.match(r'https?://([^/]+)', r['url'])
    if domain and by_domain[domain.group(1)]:
        # 每个域名抽 2 个
        if r['name'] in by_domain[domain.group(1)][:2]:
            tasks.append((r['name'], r['url']))

print(f'抽样探测: {len(tasks)}')
with concurrent.futures.ThreadPoolExecutor(max_workers=15) as ex:
    for i, r in enumerate(ex.map(probe, tasks)):
        name, url, st, status, detail = r
        tag = {'OK_m3u8': '✅', 'fetch_fail': '❌网络', 'no_m3u8': '⚠️坏'}.get(status, '?')
        print(f'  {tag} {name:25s} [{st}] {status:12s} {detail[:60]}  {url[:70]}')

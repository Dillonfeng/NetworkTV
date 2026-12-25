// 房山融媒 live_list 全量解析：找出 24h 电视/本地直播条目
const https = require('https');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, ref) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const rq = https.get(u, { headers: { 'User-Agent': UA, 'Referer': ref || 'https://www.funhillrm.cn/' }, timeout: 15000, rejectUnauthorized: false }, (r) => {
      let d = ''; r.setEncoding('utf8'); r.on('data', (c) => { if (d.length < 800000) d += c; });
      r.on('end', () => fin({ code: r.statusCode, body: d }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const r = await get('https://mapinew.funhillrm.cn/api/open/fs/live_list.php');
  let list = [];
  try { list = JSON.parse(r.body); } catch (e) { console.log('parse fail', String(r.body).slice(0, 120)); }
  console.log('条目', list.length);
  const byType = {};
  list.forEach((x) => { byType[x.live_type] = (byType[x.live_type] || 0) + 1; });
  console.log('live_type 分布', JSON.stringify(byType));
  list.slice(0, 8).forEach((x) => console.log(' ', x.id, x.live_type, 'video=' + x.has_live_video, 'status=' + x.status, x.title.slice(0, 24), x.share_url ? '' : ''));
  const local = list.filter((x) => x.live_type === 'local' || x.has_live_video === 1);
  console.log('本地/有视频条目数', local.length);
  local.slice(0, 5).forEach((x) => console.log('  LOCAL', x.id, x.title, x.share_url));
  // 取一条详情看 streams 结构
  const one = local[0] || list[0];
  if (one) {
    for (const u of [
      'https://mapinew.funhillrm.cn/api/open/fs/live_info.php?id=' + one.id,
      'https://mapinew.funhillrm.cn/api/open/fs/live_detail.php?id=' + one.id,
      'https://mapinew.funhillrm.cn/api/open/fs/live.php?id=' + one.id
    ]) {
      const d = await get(u);
      console.log('==', u, '->', d.code || d.err, String(d.body || '').slice(0, 300));
    }
  }
})();

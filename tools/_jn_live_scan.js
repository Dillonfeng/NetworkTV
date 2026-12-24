const https = require('https');
const fs = require('fs');

const CP = 'companyId=58CE1F28EF5E42F6&productId=BF96FCFFC0B742748464BD43136DFD55&serviceCode=YUNSHI_XSGL&userId=07DE0C1CBDEB45A49683784284A049CC&appCode=FABU_YUNSHI';
const BASE = 'https://quehuamtydazzle.ijntv.cn/xyapi/api/xy/toc/v1/queryLivePageList';

function get(url) {
  return new Promise((res, rej) => {
    const rq = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Referer': 'https://m.ijntv.cn/',
        'Accept': 'application/json, text/plain, */*',
      },
    }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(new Error('bad json len=' + d.length)); } });
    });
    rq.setTimeout(15000, () => { rq.destroy(new Error('timeout')); });
    rq.on('error', rej);
  });
}

(async () => {
  const pageNum = 100;
  let page = 1, totalPage = 1, all = [];
  do {
    const j = await get(BASE + '?' + CP + '&currentPage=' + page + '&pageNum=' + pageNum);
    if (!j || j.code !== 0 || !j.data) { console.log('page', page, 'fail', JSON.stringify(j).slice(0, 200)); break; }
    totalPage = j.data.totalPage || 1;
    const rs = j.data.results || [];
    all = all.concat(rs);
    console.log('page ' + page + '/' + totalPage + ' got ' + rs.length + ' total=' + j.data.totalRecord);
    page++;
  } while (page <= totalPage && page <= 10);

  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_jn_live_all.json', JSON.stringify(all, null, 1), 'utf8');
  console.log('saved', all.length);

  const live = all.filter(x => x.liveStatus === 'live');
  console.log('liveStatus=live count =', live.length);
  const kw = ['频道', '新闻综合', '电视台', '综合', '都市', '文旅', '体育', '生活', '少儿'];
  const cand = all.filter(x => kw.some(k => (x.roomName || '').includes(k)));
  console.log('--- roomName 含频道类关键词 ---');
  for (const x of cand) {
    const st = (x.lives && x.lives[0] && x.lives[0].stream) || '';
    console.log([x.liveStatus, x._id, x.roomName, st.slice(0, 90)].join(' | '));
  }
  console.log('--- 全部 live 状态房间名 ---');
  for (const x of live) console.log([x._id, x.roomName].join(' | '));
})();
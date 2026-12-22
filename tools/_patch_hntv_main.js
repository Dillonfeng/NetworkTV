const fs = require('fs');
const P = 'E:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(P, 'utf8');
if (s.includes('serveHntv')) { console.log('已存在 serveHntv，跳过'); process.exit(0); }

const block = `// ===== 大象网（河南广播电视台）「看电视」H5 直播接口（/hntv?n=<频道名>）=====
// 页面：https://static.hntv.tv/kds/ ，接口：https://pubmod.hntv.tv/program/getAuth/live/class/program/11/
// 必须带 sign / timestamp 两个请求头：sign = sha256('6ca114a836ac7d73' + unix秒)，否则 {"code":-2,"msg":"sign签名校验失败"}。
// 返回 13 路省级频道；streams[0] 是 hndt 自家 CDN 的 tokenhash 地址（实测一律 403），
// video_streams[0] 是腾讯云转码流（wsSecret/wsTime，约 4 小时过期，1080p H.264 + AAC，实测可播）。
const HNTV_API = 'https://pubmod.hntv.tv/program/getAuth/live/class/program/11/';
const HNTV_SIGN_KEY = '6ca114a836ac7d73';
let HNTV_LIST = null;
let HNTV_AT = 0;
let HNTV_WAIT = null;
function _hntvFetch(cb) {
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('sha256').update(HNTV_SIGN_KEY + ts).digest('hex');
  const req = https.get(HNTV_API, {
    headers: { 'user-agent': UA, sign, timestamp: String(ts), referer: 'https://static.hntv.tv/kds/' },
    timeout: 9000, agent: httpsAgent,
  }, (r) => {
    let d = ''; r.on('data', (c) => d += c);
    r.on('end', () => {
      let list = null;
      try { list = JSON.parse(d); } catch (e) {}
      if (!Array.isArray(list) || !list.length) { cb(new Error('hntv api ' + r.statusCode + ' ' + d.slice(0, 80))); return; }
      HNTV_LIST = list; HNTV_AT = Date.now();
      cb(null, list);
    });
  });
  req.on('timeout', () => req.destroy(new Error('hntv api timeout')));
  req.on('error', cb);
}
function _hntvList(cb) {
  if (HNTV_LIST && Date.now() - HNTV_AT < 1200000) { cb(null, HNTV_LIST); return; }
  if (HNTV_WAIT) { HNTV_WAIT.push(cb); return; }
  HNTV_WAIT = [cb];
  _hntvFetch((e, list) => {
    const q = HNTV_WAIT || []; HNTV_WAIT = null;
    q.forEach((f) => f(e, list));
  });
}
function serveHntv(u, res) {
  const name = (u.searchParams.get('n') || '').trim();
  const cid = (u.searchParams.get('c') || '').trim();
  _hntvList((e, list) => {
    if (e || !list) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv list failed: ' + (e && e.message));
      return;
    }
    let c = cid ? list.find((x) => String(x.cid) === cid) : null;
    if (!c && name) c = list.find((x) => x.name === name) || list.find((x) => x.name.indexOf(name) !== -1);
    if (!c) {
      res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv not found: ' + (name || cid));
      return;
    }
    const play = (c.video_streams || [])[0] || (c.streams || [])[0];
    if (!play) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv no stream: ' + c.name);
      return;
    }
    console.log('[hntv] ' + c.name + ' -> ' + play.slice(0, 100));
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(play) }));
    res.end();
  });
}
`;
const anchor = '// ===== 91kds 专线频道';
if (!s.includes(anchor)) throw new Error('找不到 91kds 锚点');
s = s.replace(anchor, block + anchor);

// 路由
const routeOld = "  if (u.pathname === '/kds') { serveKds(u, res); return; }";
if (!s.includes(routeOld)) throw new Error('找不到 /kds 路由');
s = s.replace(routeOld, routeOld + "\n  if (u.pathname === '/hntv') { serveHntv(u, res); return; }");

// Referer：河南台 CDN 需要 static.hntv.tv
const refOld = "      (/sms\\.yyrtv\\.com/i.test(u.hostname) ? { referer: 'https://www.yyrtv.com/' } : {}));";
if (!s.includes(refOld)) throw new Error('找不到 referer 规则锚点');
s = s.replace(refOld, "      (/sms\\.yyrtv\\.com/i.test(u.hostname) ? { referer: 'https://www.yyrtv.com/' } :\n      // 河南台 hndt/tvcdn/hntv 系列 CDN 校验来源站点\n      (/(^|\\.)(hndt\\.com|hntv\\.tv)$/i.test(u.hostname) ? { referer: 'https://static.hntv.tv/' } : {})));");

fs.writeFileSync(P, s, 'utf8');
console.log('main.js 已插入 serveHntv，长度', s.length);

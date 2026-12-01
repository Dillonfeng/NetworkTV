const fs=require("fs");
const p="G:/Home PC/NetworkTV/main.js";
let t=fs.readFileSync(p,"utf8");
if(t.indexOf("/rz")>=0 && t.indexOf("serveRz")>=0){ console.log("ALREADY PATCHED"); process.exit(0); }
const anchor="function serveProxy(req, res) {";
const rz=[
"// ---- 日照（rzw）签名刷新：channel.php 每次签发带 _upt 的 CDN 地址，静态写死会过期 ----",
"let rzCache = { t: 0, list: null };",
"function rzFetchList(cb) {",
"  const now = Date.now();",
"  if (rzCache.list && now - rzCache.t < 30000) { cb(null, rzCache.list); return; }",
"  const req = https.get({ host: 'mapi.rzw.com.cn', path: '/api/v1/channel.php', headers: { 'User-Agent': UA, 'Referer': 'https://www.rzw.com.cn/' } }, (r) => {",
"    let b = ''; r.on('data', (d) => b += d);",
"    r.on('end', () => { try { const j = JSON.parse(b); rzCache.list = j; rzCache.t = now; cb(null, j); } catch (e) { cb(e); } });",
"  });",
"  req.on('error', cb);",
"  req.setTimeout(8000, () => { req.destroy(); cb(new Error('rz timeout')); });",
"}",
"function serveRz(u, res) {",
"  const c = (u.searchParams.get('c') || '').toLowerCase();",
"  rzFetchList((e, j) => {",
"    if (e || !j) { res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('rz error'); return; }",
"    let hit = null;",
"    const re = new RegExp('/' + c + '/(playlist|live)\\\\.m3u8');",
"    for (const x of j) {",
"      const s = (x.channel_stream && x.channel_stream[0] && x.channel_stream[0].m3u8) || '';",
"      if (x.audio_only) continue;",
"      if (re.test(s)) { hit = s; break; }",
"    }",
"    if (!hit) { res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('no channel ' + c); return; }",
"    console.log('[rz] ' + c + ' -> ' + hit.slice(0, 72));",
"    res.writeHead(302, Object.assign({}, CORS, { location: hit }));",
"    res.end();",
"  });",
"}",
"",
"function serveProxy(req, res) {"].join("\r\n");
if(t.indexOf(anchor)<0){ console.log("ANCHOR MISS"); process.exit(1); }
t=t.replace(anchor, rz);
t=t.replace("  if (u.pathname === '/probe') { serveProbe(u, res); return; }", "  if (u.pathname === '/probe') { serveProbe(u, res); return; }\r\n  if (u.pathname === '/rz') { serveRz(u, res); return; }");
fs.writeFileSync(p,t,"utf8");
console.log("PATCHED ok");
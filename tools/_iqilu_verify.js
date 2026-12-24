const https = require('https'); const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const ALY='BWRFYSNCOGIXUTPA', PAD='0000000000000000', MXPX='QZMVKTRHPLXADJNE';
const md5 = (x) => crypto.createHash('md5').update(x,'utf8').digest('hex');
function enc(o){const c=crypto.createCipheriv('aes-128-cbc',Buffer.from(ALY,'utf8'),Buffer.from(PAD,'utf8'));return Buffer.concat([c.update(JSON.stringify(o),'utf8'),c.final()]).toString('base64');}
function dec(b){const d=crypto.createDecipheriv('aes-128-cbc',Buffer.from(ALY,'utf8'),Buffer.from(PAD,'utf8'));return Buffer.concat([d.update(Buffer.from(b,'base64')),d.final()]).toString('utf8');}
function call(u, opts, body) { return new Promise((res) => { const q = https.request(u, opts, (r) => { const ch=[]; r.on('data',c=>ch.push(c)); r.on('end',()=>res({s:r.statusCode,b:Buffer.concat(ch).length>0?Buffer.concat(ch).toString('binary'):'',len:Buffer.concat(ch).length})); }); q.on('error',e=>res({s:0,b:e.message,len:0})); q.on('timeout',()=>{q.destroy();res({s:0,b:'timeout',len:0});}); if(body) q.write(body); q.end(); }); }
const MAP = [['sdtv','山东卫视','24581'],['qlpd','齐鲁','24584'],['ggpd','新闻','24602'],['typd','体育休闲','24587'],['shpd','生活','24596'],['zypd','综艺','24593'],['nkpd','农科','24599'],['yspd','文旅','24590'],['sepd','少儿','24605']];
(async () => {
  for (const [slug, name, cid] of MAP) {
    const ref = { 'User-Agent': UA, 'Referer': 'https://v.iqilu.com/live/' + slug + '/', 'Origin': 'https://v.iqilu.com', 'Accept': '*/*, text/plain, */*' };
    await call('https://feiying.litenews.cn/api/v1/auth/pulse', { method:'GET', headers: ref, timeout: 10000 });
    const ms = Date.now(); const body = enc({ channelMark: String(cid) });
    const r = await call('https://feiying.litenews.cn/api/v1/auth/exchange?t=' + ms + '&s=' + md5(String(cid) + ms + MXPX), { method:'POST', headers: Object.assign({ 'Content-Type':'text/plain', 'Content-Length': Buffer.byteLength(body), 'X-Requested-With':'XMLHttpRequest' }, ref), timeout: 10000 }, body);
    let url = null; try { url = JSON.parse(dec(r.b.trim())).data; } catch(e) {}
    if (!url) { console.log(name.padEnd(5), '签名FAIL', (r.b||'').slice(0,40)); continue; }
    const pl = await call(url, { method:'GET', headers:{'User-Agent':UA}, timeout: 12000 });
    const txt = pl.b;
    const isM = txt.indexOf('#EXTM3U') >= 0;
    const lines = txt.split(/\r?\n/).filter(l => l && l[0] !== '#');
    const ext = /#EXTINF:([\d.]+)/.exec(txt);
    let segLen = 0, segS = 0;
    if (lines.length) {
      const su = new URL(lines[lines.length-1], url).toString();
      const sg = await call(su, { method:'GET', headers:{'User-Agent':UA}, timeout: 15000 });
      segLen = sg.len; segS = sg.s;
    }
    const kbps = (segLen && ext) ? Math.round(segLen * 8 / parseFloat(ext[1]) / 1000) : 0;
    console.log(name.padEnd(5), '列表=' + (isM?'OK':'NG') + '(' + pl.s + ')', '片数=' + lines.length, 'EXTINF=' + (ext?ext[1]:'-'), '末片=' + segS + '/' + Math.round(segLen/1024) + 'KB', '≈' + kbps + 'kbps', (isM && segLen > 20000) ? '✅可播' : '❌可疑');
    console.log('        ' + url.slice(0, 130));
  }
})();

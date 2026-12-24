const fs = require('fs');
const http = require('http');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const c = list.find((x) => x.name === '都市频道');
const s = c.video_streams[0];
const u = new URL(s);
http.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126' }, timeout: 10000 }, (res) => {
  let d = ''; res.on('data', (x) => d += x); res.on('end', () => {
    console.log(res.statusCode, JSON.stringify(res.headers));
    console.log('BODY>>>' + d.slice(0, 600));
  });
});

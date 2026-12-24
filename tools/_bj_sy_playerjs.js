// 下载 cmcMediaPlayer.js 看直播地址构造方式
const https = require('https');
const fs = require('fs');
const path = require('path');
https.get('https://vmsplayer.sydst.chinamcloud.com/cmcMediaPlayer.js', { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 15000, rejectUnauthorized: false }, (r) => {
  let d = ''; r.setEncoding('utf8'); r.on('data', (c) => d += c);
  r.on('end', () => {
    fs.writeFileSync(path.join(__dirname, '_bj_sy_player.js'), d, 'utf8');
    console.log('bytes', d.length, 'HTTP', r.statusCode);
    // 找 URL 模板与直播关键词
    const pats = [/[a-zA-Z0-9_\.\-]+\.(?:m3u8|flv|php|do|action)[^"'\s]{0,40}/g, /live[A-Za-z]{0,20}/g, /\/[a-zA-Z0-9_\-\/]{4,60}/g];
    const urls = d.match(/https?:\/\/[^"'\s\\]{6,90}/g) || [];
    console.log('URL 样本:', [...new Set(urls)].slice(0, 15).join('\n  '));
    const kw = ['live', 'auth_key', 'livepgc', 'hls', 'getLive', 'channel'];
    kw.forEach((k) => {
      const re = new RegExp(k, 'gi'); let m; const seen = new Set();
      while ((m = re.exec(d)) && seen.size < 5) {
        const s = d.slice(Math.max(0, m.index - 50), m.index + 80).replace(/\s+/g, ' ');
        if (!seen.has(s)) { seen.add(s); console.log('KW[' + k + ']', s); }
      }
    });
  });
}).on('error', (e) => console.log('ERR', e.message));

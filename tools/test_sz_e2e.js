// 用 curl.exe 拿 /sz 签发 URL，再 ffmpeg 验规格
const { execFile } = require('child_process');
const path = require('path');
const FF = path.join(__dirname, 'bin', 'ffmpeg.exe');

const channels = ['都市频道', '电视剧频道', '少儿频道'];

async function testOne(name) {
  return new Promise(res => {
    execFile('curl.exe', ['-sI', '-o', 'NUL', '-w', '%{redirect_url}', 'http://127.0.0.1:8321/sz?c=' + encodeURIComponent(name)], { timeout: 10000 }, (e, so, se) => {
      const loc = String(so || '').trim();
      if (!loc || loc.startsWith('http') === false) { console.log(name + ' -> NO REDIRECT: ' + loc); res(); return; }
      console.log(name + ' -> ' + loc.slice(0, 100));
      execFile(FF, ['-hide_banner','-analyzeduration','2M','-probesize','2M','-user_agent','Mozilla/5.0','-headers','Referer: https://www.sztv.com.cn/\r\n','-i',loc,'-t','10','-f','null','-'], { timeout: 25000, maxBuffer: 1<<21 }, (e2, so2, se2) => {
        const s = String(se2 || '');
        const v = /Stream.*Video:([^\n]+)/.exec(s);
        const a = /Audio:(\w+)/.exec(s);
        const sp = /speed=([\d.]+)x/.exec(s);
        const sz = /video:(\d+)kB/.exec(s);
        const r = /(\d{3,5})x(\d{3,5})/.exec(v ? v[1] : '');
        if (!v) console.log('  FAIL: ' + String(e2?.message || s.slice(0, 200)));
        else console.log('  OK  ' + (r ? r[1] + 'x' + r[2] : '?') + ' ' + v[1].split(',')[0] + ' audio=' + (a ? a[1] : '?') + ' speed=' + (sp ? sp[1] : '?') + 'x kB=' + (sz ? sz[1] : '?'));
        res();
      });
    });
  });
}

(async () => {
  for (const c of channels) await testOne(c);
})();

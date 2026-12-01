// 验卫视/卫视4K/宜和购物 三个还没加的频道规格
const { execFile } = require('child_process');
const path = require('path');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');

const CH = [
  ['深圳卫视',   '深圳卫视'],
  ['卫视4K',     '卫视4K'],
  ['宜和购物',   '宜和购物'],
];

(async () => {
  for (const [label, param] of CH) {
    await new Promise(res => {
      const proxy = 'http://127.0.0.1:8321/sz?c=' + encodeURIComponent(param);
      // 先 curl 拿 302 后的真实 URL
      execFile('curl.exe', ['-sI', '-o', 'NUL', '-w', '%{redirect_url}', proxy], { timeout: 10000 }, (e, so) => {
        const loc = String(so || '').trim();
        if (!loc || !loc.startsWith('http')) {
          console.log('FAIL ' + label + ': no redirect (' + loc + ')');
          res(); return;
        }
        console.log(label + ' -> ' + loc.slice(0, 90));
        execFile(FF, ['-hide_banner','-analyzeduration','2M','-probesize','2M','-user_agent','Mozilla/5.0','-headers','Referer: https://www.sztv.com.cn/\r\n','-i',loc,'-t','10','-f','null','-'],
          { timeout: 25000, maxBuffer: 1<<21 }, (e2, so2, se2) => {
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
})();

const { execFile } = require('child_process');
const path = require('path');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');

const URLS = [
  ['都市',  'https://sztv-live.sztv.com.cn/ZwxzUXr/500/d1ujwsz.m3u8?sign=cccd7dd53b2843b0846f3b39f65ea0ca&t=6b0d54a7'],
  ['电视剧','https://sztv-live.sztv.com.cn/4azbkoY/500/qrhasbm.m3u8?sign=642f21fe89fd30e8840afa7744f46ba3&t=6b0d5518'],
  ['少儿',  'https://sztv-live.sztv.com.cn/1SIQj6s/500/q4rdSsQ.m3u8?sign=abc77b680a6403a51a5db314d27881c6&t=6b0d552a'],
];

(async () => {
  for (const [n, u] of URLS) {
    await new Promise(res => {
      const args = ['-hide_banner','-analyzeduration','2M','-probesize','2M','-user_agent','Mozilla/5.0','-headers','Referer: https://www.sztv.com.cn/\r\nAccept: */*\r\n','-i',u,'-t','12','-f','null','-'];
      execFile(FF, args, {timeout:30000, maxBuffer: 1<<21}, (e, so, se) => {
        const s=String(se||'');
        const v=/Stream #\d+:\d+.*?: Video: ([^\n]+)/.exec(s);
        const a=/Audio: (mp2|aac|ac3|mp3)/.exec(s);
        const sp=/speed=([\d.]+)x/.exec(s);
        const sz=/video:(\d+)kB/.exec(s);
        const r=/(\d{3,5})x(\d{3,5})/.exec(v?v[1]:'');
        if(!v){console.log('FAIL '+n+': '+String(e?.message||s.slice(0,400)));}
        else{console.log('OK  '+n+' '+(r?r[1]+'x'+r[2]:'?')+' '+v[1].split(',')[0]+' audio='+(a?a[1]:'none')+' speed='+(sp?sp[1]:'?')+'x video kB='+(sz?sz[1]:'?'));}
        res();
      });
    });
  }
})();

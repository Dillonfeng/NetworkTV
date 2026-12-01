const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');
const CAND = [
  ['东莞新闻综合', 'http://121.199.48.54/live1/gddgtv.m3u8?id=gddgtv1&usign=Gp4j6VjOiQ7iqQ83XxobXw'],
  ['韶关新闻综合', 'http://121.199.48.54/live1/gdjytv.m3u8?id=gdjytv2&usign=Gp4j6VjOiQ7iqQ83XxobXw'],
  ['汕头经济生活', 'http://121.199.48.54/live1/gdsttv.m3u8?id=gdsttv2&usign=Gp4j6VjOiQ7iqQ83XxobXw'],
  ['清远新闻综合', 'https://vlivestream.qyrb.cn/qyLiveSlow/74.m3u8'],
  ['珠海生活', 'http://120.237.252.67:8800/hls/41/index.m3u8'],
  ['河源综合', 'http://tmpstream.hyrtv.cn/xwzh/sd/live.m3u8'],
  ['河源公共', 'http://tmpstream.hyrtv.cn/hygg/sd/live.m3u8'],
  ['梅州综合', 'http://pili-live-rtmp.tvliving.gdmztv.com/meizhou-tvliving/mztv1.m3u8'],
  ['梅州二套', 'http://pili-live-rtmp.tvliving.gdmztv.com/meizhou-tvliving/mztv2.m3u8'],
  ['阳江综合', 'https://live.yjtvw.com:8081/live/smil:yjtv1.smil/playlist.m3u8'],
  ['阳江公共', 'https://live.yjtvw.com:8081/live/smil:yjtv2.smil/playlist.m3u8'],
  ['云浮综合', 'https://pili-live-hdl-ysx.tianma3600.com/gdyf/gdyfzh.m3u8'],
  ['云浮公共', 'https://pili-live-hdl-ysx.tianma3600.com/gdyf/gdyfgg.m3u8'],
  ['梅州梅江', 'http://gcalic.v.myalicdn.com/gc/gllj01_1/index.m3u8'],
  ['汕头小公园', 'http://gcksc.v.kcdnvip.com/gc/gc/bsszjs_1/index.m3u8'],
];
function probe(name, url) {
  return new Promise((res) => {
    const args = ['-hide_banner','-analyzeduration','2M','-probesize','2M','-i',url,'-t','10','-f','null','-'];
    execFile(FF, args, { timeout: 22000, maxBuffer: 1<<20 }, (err, stdout, stderr) => {
      const out = String(stderr || '');
      const v = /Stream #\d+:\d+.*?: Video: ([^\n]+)/.exec(out);
      const a = /Audio: (mp2|aac|ac3)/.exec(out);
      const sp = /speed=([\d.]+)x/.exec(out);
      const sz = /video:(\d+)kB/.exec(out);
      if (!v) return res({ name, url, ok:false, why:'no-video' });
      res({ name, url, ok:true, video:v[1].trim().slice(0,90), audio:a?a[1]:'none', speed:sp?parseFloat(sp[1]):null, vkb:sz?parseInt(sz[1]):0 });
    });
  });
}
(async () => {
  const out = [];
  for (let i=0;i<CAND.length;i+=3) {
    const r = await Promise.all(CAND.slice(i,i+3).map(([n,u])=>probe(n,u)));
    r.forEach(x=>{ out.push(x); console.log(JSON.stringify(x)); });
  }
  fs.writeFileSync(path.join(__dirname,'..','data','gd_city_probe.json'), JSON.stringify(out,null,2));
  console.log('---');
  out.filter(x=>x.ok).forEach(x=>console.log('OK '+x.name+' | '+x.video+' | speed '+x.speed));
  out.filter(x=>!x.ok).forEach(x=>console.log('FAIL '+x.name));
})();
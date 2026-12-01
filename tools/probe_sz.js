// 深圳候选源批量 ffmpeg 探测
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');

const CAND = [
  // A. sztv.php 转发接口
  ['深圳都市',         'http://149.129.100.78/sztv.php?id=2'],
  ['深圳电视剧',       'http://149.129.100.78/sztv.php?id=3'],
  ['深圳公共',         'http://149.129.100.78/sztv.php?id=4'],
  ['深圳财经生活',     'http://149.129.100.78/sztv.php?id=5'],
  ['深圳娱乐',         'http://149.129.100.78/sztv.php?id=6'],
  ['深圳少儿',         'http://149.129.100.78/sztv.php?id=7'],
  ['深圳移动电视',     'http://149.129.100.78/sztv.php?id=8'],
  // B. 183.11 节点
  ['深圳少儿(183.11)',     'http://183.11.239.36:808/hls/157/index.m3u8'],
  ['深圳电视剧(183.11)',   'http://183.11.239.36:808/hls/141/index.m3u8'],
  // C. 蛇口
  ['深圳蛇口',         'http://218.17.99.211:82/hls/d4encs75.m3u8'],
  // D. 121.199 节点
  ['深圳少儿(121.199)',   'http://121.199.48.54/live1/jsbv1.m3u8?id=gdszse&usign=GF9Db2lPK6bfQMH_Qd5JWw'],
  ['深圳移动(121.199)',   'http://121.199.48.54/live1/jsbv1.m3u8?id=gdszyd&usign=GF9Db2lPK6bfQMH_Qd5JWw'],
  // E. 51kandianshi（之前搜出来的 szgd 路径，名字写错成苏州，实为常熟？但试试）
  ['51kandianshi szgd1', 'https://live-auth.51kandianshi.com/szgd/csztv1.m3u8'],
  ['51kandianshi szgd2', 'https://live-auth.51kandianshi.com/szgd/csztv2.m3u8'],
  ['51kandianshi szgd3', 'https://live-auth.51kandianshi.com/szgd/csztv3.m3u8'],
  ['51kandianshi szgd4', 'https://live-auth.51kandianshi.com/szgd/csztv4.m3u8'],
  ['51kandianshi szgd5', 'https://live-auth.51kandianshi.com/szgd/csztv5.m3u8'],
  ['51kandianshi szgd4k', 'https://live-auth.51kandianshi.com/szgd/csztv4k_hd.m3u8'],
];

function probe(name, url) {
  return new Promise((res) => {
    const args = ['-hide_banner','-analyzeduration','2M','-probesize','2M','-i',url,'-t','10','-f','null','-'];
    execFile(FF, args, { timeout: 22000, maxBuffer: 1<<20 }, (err, stdout, stderr) => {
      const out = String(stderr || '');
      const v = /Stream #\d+:\d+.*?: Video: ([^\n]+)/.exec(out);
      const a = /Audio: (mp2|aac|ac3|mp3)/.exec(out);
      const sp = /speed=([\d.]+)x/.exec(out);
      const sz = /video:(\d+)kB/.exec(out);
      const reso = /(\d{3,5})x(\d{3,5})/.exec(v ? v[1] : '');
      if (!v) return res({ name, url, ok:false, why:'no-video', err: String(err?.message||out.slice(0,200)) });
      res({
        name, url, ok:true,
        video: v[1].trim().slice(0,80),
        audio: a?a[1]:'none',
        w: reso?parseInt(reso[1]):0,
        h: reso?parseInt(reso[2]):0,
        speed: sp?parseFloat(sp[1]):null,
        vkb: sz?parseInt(sz[1]):0,
      });
    });
  });
}

(async () => {
  const out = [];
  for (let i=0;i<CAND.length;i+=4) {
    const r = await Promise.all(CAND.slice(i,i+4).map(([n,u])=>probe(n,u)));
    r.forEach(x=>{ out.push(x); console.log(JSON.stringify(x)); });
  }
  fs.writeFileSync(path.join(__dirname,'..','data','sz_probe.json'), JSON.stringify(out,null,2));
  console.log('--- 汇总 ---');
  out.filter(x=>x.ok).forEach(x=>console.log('OK  '+x.name+'  '+x.w+'x'+x.h+'  '+x.video.split(',')[0]+'  speed '+x.speed+'x  vkb '+x.vkb));
  out.filter(x=>!x.ok).forEach(x=>console.log('FAIL '+x.name+'  '+x.why));
})();

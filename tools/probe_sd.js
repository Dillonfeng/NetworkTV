const { execFile } = require('child_process');
const fs=require('fs'); const path=require('path');
const FF=path.join(__dirname,'..','bin','ffmpeg.exe');
const C=[
 ['烟台新闻综合','http://live.yantaitv.cn/live/212803c257394d429606a0815d20e3ce/710c510f5a5441cb8fc062e2dd3e1a76.m3u8'],
 ['烟台公共','http://live.yantaitv.cn/live/412a6764092149faa58f80a0fd8004e9/22bbe85c960145dc95fc25e699d0fb3a-1.m3u8'],
 ['烟台经济科技','http://live.yantaitv.cn/live/27f84144e95a4652ae9e5c211b2a6b55/405f3e33ba384aa0a16014d0becd1261-1.m3u8'],
 ['烟台影视频道','http://live.yantaitv.cn/live/e9f1d9045d474c31884d13fa4ffbbd16/a4a9b3704d854756907845107cc56129-1.m3u8'],
 ['菏泽新闻综合','http://live.hznet.tv:1935/live/live1/500K/tzwj_video.m3u8'],
 ['菏泽经济生活','http://live.hznet.tv:1935/live/live2/500K/tzwj_video.m3u8'],
 ['菏泽影视频道','http://zb.hezegd.com:1935/live/hztv3/1000k/tzwj_video.m3u8'],
 ['枣庄新闻综合','http://stream.zztvzd.com/1/sd/live.m3u8'],
 ['枣庄公共','http://stream.zztvzd.com/3/sd/live.m3u8'],
 ['枣庄教育','http://stream.zztvzd.com/2/sd/live.m3u8'],
 ['东营综合','http://stream.hhek.cn/xwzh/sd/live.m3u8'],
 ['东营公共','http://stream.hhek.cn/ggpd/sd/live.m3u8'],
 ['东营科教','http://stream.hhek.cn/dyjy/sd/live.m3u8'],
 ['德州图文','http://video.dztv.tv:1935/live/dztw_gq/playlist.m3u8'],
 ['聊城新闻综合','http://m3u8.channellive.lcbtv.com/nmip-media/channellive/channel101173/playlist.m3u8'],
 ['聊城公共','http://m3u8.channellive.lcbtv.com/nmip-media/channellive/channel101246/playlist.m3u8'],
 ['日照新闻综合','http://live.rzw.com.cn/xwzh/sd/live.m3u8'],
 ['日照公共','http://live.rzw.com.cn/kzpd/sd/live.m3u8'],
 ['日照科教','http://live.rzw.com.cn/ggpd/sd/live.m3u8'],
 ['滨州新闻综合','http://stream.bzcm.net/2/sd/live.m3u8'],
 ['青岛城阳','http://pili-live-rtmp.56.i2863.com/i2863-56/live_56_307317.m3u8'],
 ['潍坊iqilu抽样','http://121.199.48.54/live1/iqilu.m3u8?id=sdwftv1&usign=Gp4j6VjOiQ7iqQ83XxobXw'],
];
function probe(name,url){
  return new Promise(res=>{
    execFile(FF,['-hide_banner','-analyzeduration','2M','-probesize','2M','-i',url,'-t','8','-f','null','-'],{timeout:20000,maxBuffer:1048576},(e,so,se)=>{
      const o=String(se||'');
      const v=/Stream #\d+:\d+.*?: Video: ([^\n]+)/.exec(o);
      const sp=/speed=([\d.]+)x/.exec(o);
      if(v){ res({name:name,url:url,ok:true,video:v[1].trim().slice(0,80),speed:sp?parseFloat(sp[1]):null}); }
      else { res({name:name,url:url,ok:false}); }
    });
  });
}
(async()=>{
  const out=[];
  for(let i=0;i<C.length;i+=4){
    const r=await Promise.all(C.slice(i,i+4).map(function(x){ return probe(x[0],x[1]); }));
    r.forEach(function(x){ out.push(x); });
  }
  fs.writeFileSync(path.join(__dirname,'..','data','sd_probe.json'),JSON.stringify(out,null,1));
  out.forEach(function(x){
    if(x.ok){ console.log('OK   '+x.name+' | '+x.video+' | speed '+x.speed); }
    else { console.log('FAIL '+x.name); }
  });
})();
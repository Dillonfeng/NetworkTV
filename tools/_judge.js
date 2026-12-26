// tools/_judge.js  统一判定：入口 -> 跟随重定向 -> m3u8 正文 -> 首个分片
// 判定标准（唯一）：分片最终 200 才算可播。302 只是内部跳转，不是结论。
// 加 --video 参数时，额外用 ffmpeg 探测媒体轨：只有音频轨（纯广播/推流缺视频）判为 AUDIO-ONLY，不算可播。
const http=require('http'), https=require('https'), {URL}=require('url');
const {spawnSync}=require('child_process');
const path=require('path');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const VERIFY_VIDEO = process.argv.includes('--video');
const FFMPEG = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');
function probeTracks(url){
  try{
    const r = spawnSync(FFMPEG, ['-hide_banner','-i',url,'-t','6','-f','null','-'], {encoding:'utf8', timeout:30000, windowsHide:true});
    const s = String(r.stderr||'');
    const recognized = /Input #\d+,/.test(s);           // ffmpeg 成功识别输入才算数
    const hasV = /Stream #\d+:\d+.*?: Video:/.test(s);
    const hasA = /Stream #\d+:\d+.*?: Audio:/.test(s);
    const codec = (s.match(/Stream #\d+:\d+.*?: Video: ([a-z0-9]+)/i)||[])[1]||'';
    const wh = (s.match(/Video:.*?(\d{2,4})x(\d{2,4})/)||[]).slice(1).join('x');
    // 只有「识别成功 + 有音频 + 无视频」才可判纯音频；ffmpeg 本身失败时返回 v:null，绝不误判
    return {v: recognized ? hasV : null, a:hasA, codec, wh, recognized};
  }catch(e){ return {v:null, a:null, err:e.message}; }
}

function get(url, depth, maxBytes){
  return new Promise(res=>{
    let u; try{ u=new URL(url); }catch(e){ return res({err:'badurl'}); }
    const lib = u.protocol==='https:'?https:http;
    let req;
    try{
      req = lib.get(url, {headers:{'User-Agent':UA,'Referer':u.origin+'/'}, timeout:12000, rejectUnauthorized:false}, r=>{
        const code=r.statusCode;
        if([301,302,303,307,308].includes(code) && r.headers.location && depth<6){
          r.resume();
          let nx; try{ nx=new URL(r.headers.location, url).toString(); }catch(e){ return res({err:'badloc',code}); }
          return get(nx, depth+1, maxBytes).then(x=>res(Object.assign(x,{hops:(x.hops||0)+1})));
        }
        let d=''; r.setEncoding('utf8');
        r.on('data',c=>{ if(d.length<(maxBytes||200000)) d+=c; });
        r.on('end',()=>res({code, ct:r.headers['content-type']||'', body:d, final:url, hops:depth||0}));
      });
    }catch(e){ return res({err:e.message}); }
    req.on('timeout',()=>{ try{req.destroy();}catch(e){} res({err:'timeout'}); });
    req.on('error',e=>res({err:e.message}));
  });
}
function firstSeg(body, base){
  const lines=body.split(/\r?\n/).map(s=>s.trim()).filter(s=>s && !s.startsWith('#'));
  if(!lines.length) return null;
  const p=lines.find(l=>/\.(ts|m4s|aac|mp4|m3u8)(\?|$)/i.test(l)) || lines[0];
  return new URL(p, base).toString();
}
async function judge(name, entry){
  const r0 = await get(entry, 0, 300000);
  if(r0.err) return {name, entry, verdict:'ERR', note:r0.err};
  let body=r0.body, final=r0.final, code=r0.code, hops=r0.hops||0;
  let chain='';
  // 若入口本身就是 m3u8（已 200），继续；若是 flv 直链，200 即算可播
  if(/\.flv(\?|$)/i.test(final) && code===200) return {name, hops, code, seg:'flv200', verdict:'OK', final};
  let seg=null, segCode=null;
  for(let i=0;i<3;i++){
    if(!/^#EXTM3U/i.test(body.trim())) break;
    const s=firstSeg(body, final);
    if(!s) break;
    if(/\.m3u8(\?|$)/i.test(s)){
      const r=await get(s,0,200000);
      if(r.err) { seg=s; segCode='ERR:'+r.err; break; }
      body=r.body; final=r.final; code=r.code; hops+=r.hops||0;
      if(code!==200){ seg=s; segCode=code; break; }
      continue;
    }
    seg=s;
    const r=await get(s,0,2048);
    segCode = r.err ? ('ERR:'+r.err) : r.code;
    break;
  }
  let verdict='DEAD';
  if(segCode===200) verdict='OK';
  else if(segCode===null && code===200 && !/^#EXTM3U/i.test(body.trim())) verdict='MAYBE('+(body.trim().slice(0,20).replace(/\s/g,' ')||'empty')+')';
  let tracks=null;
  if(VERIFY_VIDEO && verdict==='OK'){
    tracks = probeTracks(final);
    if(tracks.v === false) verdict='AUDIO-ONLY';   // 只有声音没有画面：不可入库
  }
  return {name, hops, code, segCode, verdict, final, seg: seg||'', tracks};
}
(async()=>{
  let raw=process.argv[2]||'';
  if(!raw.trim().startsWith('[')) raw=require('fs').readFileSync(raw,'utf8'); // 支持传 JSON 文件路径
  const list=JSON.parse(raw);
  const out=[];
  for(const it of list){
    const r=await judge(it.name, it.url);
    out.push(r);
    const segShort = r.seg ? String(r.seg).replace(/^https?:\/\//,'').slice(0,58) : '';
    const tr = r.tracks ? ('['+ (r.tracks.v?'V':'') + (r.tracks.a?'A':'') + (r.tracks.codec?(' '+r.tracks.codec):'') + (r.tracks.wh?(' '+r.tracks.wh):'') +']') : '';
    console.log([ (r.verdict+'            ').slice(0,12), (r.name+'                    ').slice(0,20), 'hops='+ (r.hops??0), 'final='+ (r.code??r.note), 'seg='+ (r.segCode??''), tr, segShort ].join(' | '));
  }
  require('fs').writeFileSync(require('path').join(__dirname,'_judge_out.json'), JSON.stringify(out,null,1));
})();
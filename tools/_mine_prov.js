// 通用：按省挖掘地方频道 —— node tools/_mine_prov.js <省名> [并发]
// 流程：地方接口清单 → 每台全部源 → 三层判定(master→variant→ts) → 输出可播清单与入库URL
// 2026-12-25 加固：HTTP 硬超时 / 单台整体超时 / 每台增量落盘（防止一台慢源拖死全批）
const fs=require('fs'),http=require('http'),https=require('https'),crypto=require('crypto'),url0=require('url');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const KDS_CFG_API='http://tvnow-pic.xiaoyouzb.net/00000091host/1.json';
const KDS_SALT='ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
const SRC_API='http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=';
const PROV_API='http://nowtv-new.xiaoyouzb.cn/channel/get_df_channel_by_province';
const PER_ITEM_MS=+(process.env.MINE_ITEM_MS||45000);

function one(u,to=9000){return new Promise(res=>{
  let done=false,hard=null;const fin=o=>{if(!done){done=true;if(hard)clearTimeout(hard);res(o)}};
  hard=setTimeout(()=>{fin({code:0,err:'hard-timeout'})},to+4000);
  let r;try{r=(u.startsWith('https')?https:http).get(u,{headers:{'User-Agent':UA},timeout:to,rejectUnauthorized:false},x=>{
    const ch=[];x.on('data',c=>ch.push(c));x.on('end',()=>fin({code:x.statusCode,body:Buffer.concat(ch),loc:x.headers.location}));
  })}catch(e){return fin({code:0,err:e.message})}
  r.on('timeout',()=>{try{r.destroy()}catch(e){};fin({code:0,err:'timeout'})});
  r.on('error',e=>fin({code:0,err:e.message}));
});}
function qs(){const t=Math.floor(Date.now()/1000);const s=crypto.createHash('md5').update('fungolive'+t).digest('hex');return 'uid=&s_ver=1.1.5&nwtime='+t+'&sign='+s}
function ytDec(d){d=d.slice(2);d=d.slice(0,20)+d.slice(21);return Buffer.from(d,'base64').toString('utf8')}
function abs(u,base){if(!u)return '';if(u.startsWith('http'))return u;if(u.startsWith('/'))return 'http://127.0.0.1:8321'+u;try{return new url0.URL(u,base).href}catch(e){return u}}
function healDec(raw){
  const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const val=c=>B64.indexOf(c);
  for(let start=0;start<=4;start++){
    const out=[];let i=start,prev=0;
    while(i+3<raw.length){
      const a=val(raw[i]),b=val(raw[i+1]),c=val(raw[i+2]),d=val(raw[i+3]);
      if(a<0||b<0||c<0||d<0){i++;continue}
      const b1=(a<<2)|(b>>4), b2=((b&15)<<4)|(c>>2), b3=((c&3)<<6)|d;
      const bytes=[b1,b2,b3];
      let good=true;
      for(const by of bytes){
        if(prev&&(prev&0x80)){ if((by&0xC0)!==0x80){good=false;break} }
        else { if((by&0xC0)===0x80){good=false;break} }
        prev=by;
      }
      if(good){for(const by of bytes)out.push(by);i+=4}
      else {i+=1}
    }
    const s=Buffer.from(out).toString('utf8');
    if(s.trim().startsWith('[')&&!s.includes('\uFFFD'))return s;
  }
  return null;
}
function kdsBuild(cfg,origin,forceH=1){
  const at=origin.indexOf('@@');if(at>=0)origin=origin.slice(0,at);
  const H=String(cfg.host||'').replace(/^https?:\/+/,'').replace(/^\/+/,'');
  const h1=H+'/'+cfg.key1+cfg.num1,h2=H+'/'+cfg.key2+cfg.num2;
  const b7=forceH===2?h2:h1;
  let lurl=origin.replace('&pwd=jsdecode','');
  const id=origin.indexOf('&id=')!==-1?origin.substring(origin.indexOf('&id=')+4).split('&')[0]:origin.substring(origin.indexOf('?id=')+4).split('&')[0];
  for(const p of [['v.91kds.com/b7',b7],['v.91kds.com/c7',h2],['v.91kds.cn/b7',b7],['v.91kds.cn/c7',h2],['v.91kds.cn/live1',h1],['v.91kds.cn/live2',h2],['utuxx.91kds.cn/live1',h1],['utuxx.91kds.cn/live2',h2]]){lurl=lurl.split(p[0]).join(p[1])}
  const t=Math.floor(Date.now()/1000);
  const sign=crypto.createHash('md5').update(id+cfg.app+KDS_SALT+cfg.version+cfg.mac+t+cfg.ev).digest('hex');
  return lurl+'&app='+cfg.app+'&version='+cfg.version+'&mac='+cfg.mac+'&nwtime='+t+'&sign='+sign+'&ev='+cfg.ev;
}
async function deep(entry){
  let cur=entry,hop=0,depth=0;
  while(depth<5){
    const r=await one(cur);
    if(r.code>=300&&r.code<400&&r.loc&&hop<4){cur=abs(r.loc,cur);hop++;continue}
    if(r.code!==200||!r.body)return {ok:false,why:'码'+r.code+' '+(r.err||'')};
    const txt=r.body.toString('utf8',0,6000);
    if(!/^#EXTM3U/.test(txt.trim())){
      if(/^FLV/.test(txt.slice(0,3)))return {ok:false,why:'FLV需另判'};
      return {ok:false,why:'非m3u8:'+txt.replace(/\s+/g,' ').slice(0,30)};
    }
    const uris=txt.split(/\r?\n/).map(x=>x.trim()).filter(l=>l&&!l.startsWith('#'));
    if(!uris.length)return {ok:false,why:'空列表'};
    const tgt=abs(uris[0],cur);
    if(/EXT-X-STREAM-INF/.test(txt)){cur=tgt;depth++;continue}
    const sg=await one(tgt,12000);
    const kb=Math.round((sg.body?sg.body.length:0)/1024);
    if(sg.code===200&&kb>=25)return {ok:true,why:kb+'KB'};
    return {ok:false,why:'分片'+sg.code+' '+kb+'KB'};
  }
  return {ok:false,why:'层级过深'};
}
async function pool(a,n,fn){const r=new Array(a.length);let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<a.length){const k=i++;r[k]=await fn(a[k])}}));return r}
function toUrl(rec){
  const m=/^https?:\/\/v\.91kds\.(?:com|cn)\/(?:b7|c7)\/([^?]+)\?(.*)$/.exec((rec.play||'').split('@@')[0]);
  if(m){
    const f=m[1].replace(/\.m3u8$/i,'');
    const idm=/(?:^|[?&])id=([^&]+)/.exec(m[2]);
    return 'http://127.0.0.1:8321/kds?f='+f+'&id='+encodeURIComponent(idm?idm[1]:'')+(rec.h===2?'&h=2':'');
  }
  return (rec.play||'').split('@@')[0];
}
(async()=>{
  const prov=process.argv[2]; const CONC=parseInt(process.argv[3]||'3',10);
  if(!prov){console.log('用法: node tools/_mine_prov.js <省名> [并发]');process.exit(1)}
  const cfg=JSON.parse((await one(KDS_CFG_API,9000)).body.toString());
  let all=null;
  try{ all=JSON.parse(fs.readFileSync('tools/_df_all.json','utf8'))[prov] }catch(e){}
  if(!all||!all.length){
    const j=JSON.parse((await one(PROV_API+'?province='+encodeURIComponent(prov)+'&'+qs(),12000)).body.toString());
    const t=healDec(j.data); all=JSON.parse(t);
    console.log('已从接口拉取 '+prov+' '+all.length+' 条');
  }
  console.log('== '+prov+' 地方清单 '+all.length+' 条，开始判定（并发 '+CONC+'，单台上限 '+(PER_ITEM_MS/1000)+'s）');
  const partialPath='tools/_mine_'+prov+'.partial.json';
  const partial=[];
  let done=0;

  async function mineOne(it){
    const rec={name:it.name,id:it.id,ok:false,via:'',play:'',h:1,why:'',alt:[]};
    let ls=[];
    try{const r=await one(SRC_API+it.id+'&'+qs(),9000);
      const j=JSON.parse(r.body.toString());const o=JSON.parse(ytDec(j.data));
      ls=(o.sourceLabels||[]).map(x=>x.source).filter(Boolean);
    }catch(e){rec.why='取源失败';return rec}
    if(!ls.length){rec.why='无源';return rec}
    for(const s of ls){
      if(/^[a-z]+:\/\//.test(s)&&!/^https?:/.test(s)){rec.alt.push('跳过'+s.slice(0,24));continue}
      if(/pwd=jsdecode|91kds/.test(s)){
        for(const h of [1,2]){
          const r=await deep(kdsBuild(cfg,s,h));
          if(r.ok){rec.ok=true;rec.via='kds';rec.play=s;rec.h=h;rec.why=r.why;break}
          rec.alt.push('kds'+h+':'+r.why);
        }
      } else {
        const r=await deep(s);
        if(r.ok){rec.ok=true;rec.via='direct';rec.play=s;rec.why=r.why;break}
        rec.alt.push('直连:'+r.why);
      }
      if(rec.ok)break;
    }
    if(!rec.ok&&!rec.why)rec.why=(rec.alt[0]||'全源失败');
    return rec;
  }

  const res=await pool(all,CONC,async(it)=>{
    const rec=await Promise.race([
      mineOne(it).catch(e=>({name:it.name,id:it.id,ok:false,via:'',play:'',h:1,why:'异常:'+e.message,alt:[]})),
      new Promise(r=>setTimeout(()=>r({name:it.name,id:it.id,ok:false,via:'',play:'',h:1,why:'单台超时',alt:[]}),PER_ITEM_MS))
    ]);
    partial.push(rec);
    try{fs.writeFileSync(partialPath,JSON.stringify(partial,null,1))}catch(e){}
    done++;process.stdout.write('\r  '+done+'/'+all.length+'   ');
    return rec;
  });

  // 二次串行复验：并发判定会因抖动误判 404，失败项逐台重判一次
  const failedList=res.filter(x=>!x.ok);
  if(failedList.length && process.env.MINE_NO_RETRY!=='1'){
    console.log('\n  二次串行复验 '+failedList.length+' 台…');
    for(const rec of failedList){
      const again=await mineOne({name:rec.name,id:rec.id}).catch(()=>null);
      if(again&&again.ok){ Object.assign(rec,again); process.stdout.write('  [救回] '+rec.name+'\n'); }
    }
  }

  const ok=res.filter(x=>x.ok);
  console.log('\n\n=== '+prov+' 可播 '+ok.length+' 台 ===');
  ok.forEach(x=>console.log('OK  '+x.name.padEnd(14)+String(x.id).padEnd(8)+x.via.padEnd(7)+x.why.padEnd(10)+toUrl(x)));
  try{ const html=fs.readFileSync('tv_ui.html','utf8'); const have=new Set([...html.matchAll(/[?&]id=(\d{4,7})/g)].map(m=>m[1]));
    const neu=ok.filter(x=>!have.has(String(x.id)));
    console.log('\n其中 CH 未收录 '+neu.length+' 台：');
    neu.forEach(x=>console.log('  新增 '+x.name+' ('+x.id+') '+toUrl(x)));
    fs.writeFileSync('tools/_mine_'+prov+'.json',JSON.stringify({prov,at:new Date().toISOString(),ok,new:neu.map(x=>({name:x.name,id:x.id,url:toUrl(x)}))},null,1));
  }catch(e){}
  console.log('\n超时/失败明细：');
  res.filter(x=>!x.ok).forEach(x=>console.log('  -- '+x.name+'  '+x.why+'  '+(x.alt||[]).slice(0,2).join(' | ')));
  process.exit(0);
})();
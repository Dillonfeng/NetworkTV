const http=require('http');const https=require('https');const fs=require('fs');const {spawnSync}=require('child_process');
function getJSON(u){return new Promise((res,rej)=>{http.get(u,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function dl(url,out){return new Promise(res=>{https.get(url,{headers:{'User-Agent':'Mozilla/5.0'},timeout:20000},r=>{if(r.statusCode!==200){console.log('HTTP',r.statusCode);r.resume();res();return}const f=fs.createWriteStream(out);r.pipe(f);f.on('finish',()=>res())}).on('error',e=>{console.log('ERR',e.message);res()})})}
function ffprobe(file){
  const r=spawnSync('g:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe',['-i',file,'-t','2','-f','null','-'],{encoding:'utf8',timeout:20000,maxBuffer:1024*1024});
  const out=(r.stderr||'')+(r.stdout||'');
  const lines=out.split(/\r?\n/).filter(l=>/Stream|Video|error|conceal|Invalid|missing|nopicture|decode/i.test(l));
  console.log(lines.slice(0,15).join('\n'));
}
(async()=>{
  const diag=await getJSON('http://127.0.0.1:8321/diag');
  const ts=(diag.wrLog||[]).filter(h=>/\.ts(\?|$)/.test(h.url));
  if(!ts.length){console.log('no ts in diag');return}
  const base=ts[0].url.replace(/\/\d+\.ts.*$/,'/');
  console.log('base:',base);
  for(const n of [0,52,51,54]){
    const out='g:\\Home PC\\NetworkTV\\tools\\_'+n+'.ts';
    await dl(base+n+'.ts',out);
    console.log('\n=== seg '+n+' ('+(fs.existsSync(out)?fs.statSync(out).size:0)+' bytes) ===');
    if(fs.existsSync(out)) ffprobe(out);
  }
})();

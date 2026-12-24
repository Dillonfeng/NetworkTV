const http=require('http');
const https=require('https');
function getJSON(u){return new Promise((res,rej)=>{http.get(u,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function fetchText(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':'Mozilla/5.0'},timeout:15000},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>res({status:r.statusCode,body:d}))}).on('error',rej)})}
(async()=>{
  const diag=await getJSON('http://127.0.0.1:8321/diag');
  const hits=diag.wrLog||[];
  // 劫持后原始 m3u8 不再请求，从 ts 地址推导子列表地址
  const ts=hits.filter(h=>/\.ts(\?|$)/.test(h.url));
  const lastTs=ts[ts.length-1]||ts[0];
  const m=lastTs.url.match(/^(https?:\/\/[^/]+\/asp\/h5e\/hls\/(\d+)\/[^?]+\/default\/[0-9a-f]{32}\/)\d+\.ts/);
  const last={url: m[1]+m[2]+'.m3u8'};
  console.log('=== RAW FETCH ===');
  console.log('derived from ts:',lastTs.url);
  console.log('URL:',last.url);
  const raw=await fetchText(last.url);
  console.log('STATUS',raw.status,'LEN',raw.body.length);
  const lines=raw.body.split(/\r?\n/).filter(l=>l.trim());
  console.log('----- first 60 lines -----');
  console.log(lines.slice(0,60).join('\n'));
  console.log('----- total lines:',lines.length,'-----');
  // show EXTINF durations distribution
  const durs=lines.filter(l=>/^#EXTINF/.test(l)).map(l=>parseFloat(l.replace(/^#EXTINF:([0-9.]+).*/,'$1')));
  console.log('EXTINF count:',durs.length,'min:',Math.min(...durs),'max:',Math.max(...durs),'first5:',durs.slice(0,5));
  // 拉取本地裁剪后的版本
  const trimUrl='http://127.0.0.1:8321/cntv-hls?src='+encodeURIComponent(last.url);
  console.log('\n=== TRIMMED (cntv-hls) ===');
  console.log('URL:',trimUrl);
  const tr=await new Promise((res,rej)=>{http.get(trimUrl,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res({status:r.statusCode,body:d}))}).on('error',rej)});
  console.log('STATUS',tr.status,'LEN',tr.body.length);
  const tlines=tr.body.split(/\r?\n/).filter(l=>l.trim());
  console.log('----- first 24 lines -----');
  console.log(tlines.slice(0,24).join('\n'));
})().catch(e=>console.log('FATAL',e.message));

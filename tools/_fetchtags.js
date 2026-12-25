const https=require('https');
const url=process.argv[2]||'https://dh5ws01.v.cntv.cn/asp/h5e/hls/1200/0303000a/3/default/013b8a78d54d48248e8e964e439efeb2/1200.m3u8';
https.get(url,{headers:{'User-Agent':'Mozilla/5.0'},timeout:15000},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>{
  const lines=d.split(/\r?\n/);
  const tags=[...new Set(lines.filter(l=>/^#EXT/.test(l)).map(l=>l.split(/[: ]/)[0]))];
  console.log('TAGS present:',tags.join(', '));
  console.log('has KEY:',/#EXT-X-KEY/.test(d),'| has MAP:',/#EXT-X-MAP/.test(d),'| has DISC:',/#EXT-X-DISCONTINUITY/.test(d),'| has BYTERANGE:',/#EXT-X-BYTERANGE/.test(d));
  if(/#EXT-X-KEY/.test(d)){console.log('KEY lines:',lines.filter(l=>/^#EXT-X-KEY/.test(l)).slice(0,3).join('\n'))}
  if(/#EXT-X-MAP/.test(d)){console.log('MAP lines:',lines.filter(l=>/^#EXT-X-MAP/.test(l)).slice(0,3).join('\n'))}
  const durs=lines.filter(l=>/^#EXTINF/.test(l)).map(l=>parseFloat(l.split(':')[1]));
  const not10=durs.filter(x=>Math.abs(x-10)>0.01);
  console.log('non-10s segments:',not10.length,'values:',not10.slice(0,10));
  console.log('last 8 lines:'); console.log(lines.slice(-8).join('\n'));
})}).on('error',e=>console.log('ERR',e.message));

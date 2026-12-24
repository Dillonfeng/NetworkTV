// 请求 CNTV h5e main.m3u8 + 子列表，看档位/分片结构/关键帧
const https=require('https');
function get(url){return new Promise((res,rej)=>{https.get(url,{headers:{'User-Agent':'Mozilla/5.0'},timeout:15000},r=>{
  if(r.statusCode!==200){r.resume();rej(new Error('http '+r.statusCode+' '+url));return}
  let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>res(d));
}).on('error',rej).on('timeout',function(){this.destroy(new Error('timeout'))})})}
const base='https://dh5ws01.v.cntv.cn/asp/h5e/hls/1200/0303000a/3/default/780552c811e24193ad9e1fd84bc56a28';
(async()=>{
  try{
    const main=await get(base+'/main.m3u8');
    console.log('=== main.m3u8 ===');
    console.log(main.slice(0,800));
    // 找子列表 URI
    const lines=main.split(/\r?\n/);
    let sub=null;
    for(let i=0;i<lines.length;i++){if(lines[i].indexOf('#EXT-X-STREAM-INF')>=0){sub=lines[i+1];break}}
    console.log('sub uri:',sub);
    if(sub){
      const subUrl=new URL(sub,base+'/main.m3u8').href;
      console.log('sub full:',subUrl);
      const subTxt=await get(subUrl);
      const segs=subTxt.split(/\r?\n/).filter(l=>/\.ts/.test(l));
      console.log('=== sub list: segCount='+segs.length+' ===');
      console.log('first 3:',segs.slice(0,3).join(' | '));
      console.log('around 168:',segs.slice(165,172).join(' | '));
      console.log('last 3:',segs.slice(-3).join(' | '));
      // 找 EXTINF 看分片时长
      const infs=subTxt.split(/\r?\n/).filter(l=>l.indexOf('#EXTINF')>=0);
      console.log('extinf sample:',infs.slice(0,5).join(' '));
    }
  }catch(e){console.log('ERR',e.message)}
})();

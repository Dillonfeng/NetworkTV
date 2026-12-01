const fs=require('fs');
const t=fs.readFileSync(__dirname+'/qtv_main.js','utf8');
for(const k of ['aesKey','ottKey','aes','PROTECTED','ARCVIDEO']){
  let idx=0;
  while((idx=t.indexOf(k,idx))>=0){
    console.log('\n---',k,'@',idx,'---');
    console.log(t.slice(Math.max(0,idx-180),idx+180).replace(/\s+/g,' '));
    idx+=k.length;
  }
}

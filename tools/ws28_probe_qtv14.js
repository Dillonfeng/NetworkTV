const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
for(const k of ['transformProvidedAesKey','fixed_pad_iv','transformProvided','AES-128','createDecipher','CBC','ECB','WordArray']){
  let idx=0,n=0;
  while((idx=t.indexOf(k,idx))>=0 && n<4){
    console.log('\n===',k,'@',idx,'===');
    console.log(t.slice(Math.max(0,idx-120),idx+160).replace(/\s+/g,' '));
    idx+=k.length;n++;
  }
}

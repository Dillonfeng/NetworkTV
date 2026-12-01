const fs=require('fs');
const t=fs.readFileSync(__dirname+'/qtv_main.js','utf8');
for(const pat of ['i.p=','publicPath','__webpack_public','chunk.']){
  let idx=0;
  while((idx=t.indexOf(pat,idx))>=0){
    console.log(pat,'@',idx,':',t.slice(Math.max(0,idx-60),idx+80).replace(/\s+/g,' '));
    idx+=pat.length;
  }
}

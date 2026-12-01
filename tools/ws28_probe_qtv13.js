const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const ranges=[[108400,109600],[133200,135200],[175600,176800]];
for(const [a,b] of ranges){
  console.log('\n===== @',a,'=====');
  console.log(t.slice(a,b).replace(/\s+/g,' '));
}

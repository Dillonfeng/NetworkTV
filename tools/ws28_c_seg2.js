const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
fs.writeFileSync(path.join(__dirname,'c_seg_aes.js'),t.slice(52000,59000));
console.log('done');

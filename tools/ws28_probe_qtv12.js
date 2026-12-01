const fs=require('fs'),path=require('path');
const kws=['ottKey','providedAesKey','aesKey','PROTECTED','ARCVIDEO','CryptoJS','WordArray','AES','decrypt','Decrypt','0x47','0x41','VideoProtected','slice(','subarray','iv','encrypt'];
for(const n of [3,4,5,6]){
  const f=path.join(__dirname,`qtv_chunk${n}.js`);
  const t=fs.readFileSync(f,'utf8');
  console.log('\n========== chunk',n,'len',t.length,'==========');
  for(const k of kws){
    const idx=t.indexOf(k);
    if(idx>=0) console.log(' ',k,'@',idx);
  }
}

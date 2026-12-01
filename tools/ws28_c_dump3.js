const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const i=t.indexOf('decryptAESx128xCBC=function');
console.log('--- CBC helper @',i,'---');
console.log(t.slice(i-200,i+900).replace(/\s+/g,' '));
// 找 decrypt 方法封装类
for(const k of ['key:"decrypt"','decrypt:function','Decrypter','new p.default']){
  const j=t.indexOf(k);
  console.log('\n>>',k,'@',j);
}

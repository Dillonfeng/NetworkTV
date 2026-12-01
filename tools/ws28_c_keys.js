const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_player.js'),'utf8');
for(const k of ['ott','words','oty','wta']){
  const m=t.match(new RegExp(k+':"([^"]*)"'));
  if(m) console.log(k,'len=',m[1].length,'val=',m[1],'hex=',Buffer.from(m[1],'utf8').toString('hex'));
}
// chunk5 默认 IV
const c=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const iv=c.match(/new Uint8Array\(\[([\d,]+)\]\)/);
if(iv) console.log('default IV bytes=',iv[1],'-> utf16=',Buffer.from(iv[1].split(',').map(Number)),'as',Buffer.from(iv[1].split(',').map(Number)).toString('utf16le'));

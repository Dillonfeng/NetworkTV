const fs=require('fs'),path=require('path'),crypto=require('crypto');
const b=fs.readFileSync(path.join(__dirname,'qtv_seg.ts'));
const n=new Uint8Array(b);
const ott='7164786d746f74', words='46172637669646574';
const ottKey=ott+words;
console.log('ottKey len',ottKey.length);
const key0=Buffer.from(ottKey,'hex');
const iv=Buffer.from('ARCVIDEO','utf16le');
console.log('key0',key0.toString('hex'),'iv',iv.toString('hex'));
const i=n[19];
const s=(n[20]<<24|n[21]<<16|n[22]<<8|n[23])>>>0;
const o=(n[32]+1)*i, u=Math.min(o,s);
console.log('i',i,'s',s,'n32',n[32],'o',o,'u',u);
const l=b.slice(u+28,u+44);
console.log('l(head16)',l.toString('hex'));

function cbcDec(key,iv,data,autoPad){
  const d=crypto.createDecipheriv('aes-128-cbc',key,iv);
  d.setAutoPadding(!!autoPad);
  return Buffer.concat([d.update(data),d.final()]);
}
// 第一次：解 l → key1
let key1=null;
try{ key1=cbcDec(key0,iv,l,false); console.log('key1(head decrypt)',key1.toString('hex')); }
catch(e){ console.log('head decrypt err',e.message); }

// 重组主体
const i2=16*Math.floor((s+15)/16);
const u2=Buffer.alloc(i2,0);
if(o<i2){
  const seg1=b.slice(28,28+o);
  const seg2=b.slice(44+o,44+i);
  u2.write(seg1.toString('binary'),0,'binary');
  u2.write(seg2.toString('binary'),o,seg2.length,'binary');
  console.log('seg1',seg1.length,'seg2',seg2.length);
}else{
  u2.write(b.slice(28,s).toString('binary'),0,'binary');
}
for(const [label,key] of [['key1',key1],['key0',key0]]){
  if(!key)continue;
  try{
    const out=cbcDec(key,iv,u2,false);
    let g=0;for(let k=0;k<Math.min(out.length,188*6);k++)if(out[k]===0x47)g++;
    console.log(`[${label}] outlen=${out.length} 0x47=${g} head=${out.slice(0,16).toString('hex')}`);
  }catch(e){console.log(`[${label}] err`,e.message);}
}

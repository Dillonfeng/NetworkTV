const fs=require('fs'),path=require('path'),crypto=require('crypto');
const b=fs.readFileSync(path.join(__dirname,'qtv_seg.ts'));
console.log('size',b.length);
console.log('head64:',b.slice(0,64).toString('hex'));
console.log('ascii18:',JSON.stringify(b.slice(0,18).toString('latin1')));
const n=new Uint8Array(b);
const i=n[19];
const s=(n[20]<<24|n[21]<<16|n[22]<<8|n[23])>>>0;
console.log('i(n19)=',i,'s(n20..23)=',s,'n32=',n[32]);
const o=(n[32]+1)*i, u=Math.min(o,s);
console.log('o=',o,'u=',u);
console.log('iv@u+28:',b.slice(u+28,u+44).toString('hex'));
console.log('seg1 28..28+o len',o,'seg2 44+o..');
// key candidates
const ott='7164786d746f74', words='46172637669646574';
const cands={
  ottPlusWords_hex16: Buffer.from((ott+words).padEnd(32,'0').slice(0,32),'hex'),
  words_char16: Buffer.from(words.slice(0,16),'latin1'),
  ott_hex: Buffer.from(ott.padEnd(16,'0').slice(0,16),'hex'),
};
for(const [name,key] of Object.entries(cands)){
  try{
    const iv=b.slice(u+28,u+44);
    const body=b.slice(28,28+o);
    const d=crypto.createDecipheriv('aes-128-cbc',key,iv);
    d.setAutoPadding(false);
    const out=Buffer.concat([d.update(body),d.final()]);
    let g=0;for(let k=0;k<Math.min(out.length,188*4);k++)if(out[k]===0x47)g++;
    console.log(name,'key=',key.toString('hex'),'outlen',out.length,'0x47 count',g,'head',out.slice(0,16).toString('hex'));
  }catch(e){console.log(name,'ERR',e.message);}
}

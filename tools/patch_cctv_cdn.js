const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
const MAP={'CCTV-1':'cctv1','CCTV-2':'cctv2','CCTV-3':'cctv3','CCTV-4':'cctv4','CCTV-5':'cctv5','CCTV-5+':'cctv5plus','CCTV-6':'cctv6','CCTV-7':'cctv7','CCTV-8':'cctv8','CCTV-9':'cctv9','CCTV-9 (576i)':'cctv9','CCTV-10':'cctv10','CCTV-11':'cctv11','CCTV-12':'cctv12','CCTV-13':'cctv13','CCTV-14':'cctv14','CCTV-15':'cctv15','CCTV-16':'cctv16','CCTV-17':'cctv17'};
let cnt=0;
CH.forEach(c=>{
 const k=MAP[c[0]]; if(!k)return;
 const U='https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmld'+k+'_1/index.m3u8?b=200-2100';
 const l=String(c[5]).split('|').filter(u=>u&&u!==U);
 c[5]=[U].concat(l).join('|'); cnt++;
});
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('挂载央视官方CDN '+cnt+' 个频道');
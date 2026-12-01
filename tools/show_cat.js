const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8').replace(/\r\n/g,'\n');
const i=h.indexOf('var CH=['); const s=h.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<h.length;j++){const c=h[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(h.slice(s,j));
const key=process.argv[2]||'广东';
CH.filter(c=>c[0].indexOf(key)>=0).forEach(c=>{ console.log('---'+c[0]+' ['+c[2]+'] '+c[4]); String(c[5]).split('|').forEach(u=>console.log('   '+u)); });
console.log('TOTAL',CH.length);
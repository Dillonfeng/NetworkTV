const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let n=fs.readFileSync(P,'utf8').replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
const hits=CH.filter(c=>/三沙/.test(c[0]));
hits.forEach(h=>{ console.log(JSON.stringify(h,null,1)); });
console.log('TR_HOSTS 检查:'); 
const m=n.match(/var TR_HOSTS=[^\n]*/); if(m) console.log(m[0].slice(0,400));
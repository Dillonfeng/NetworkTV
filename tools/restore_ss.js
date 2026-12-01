const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html', B=P+'.bak_20261129_scan';
function parse(file){ let h=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n'); const i=h.indexOf('var CH=['); const s=h.indexOf('[',i); let d=0,j=s,inStr=false,q='';
 for(;j<h.length;j++){const c=h[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}} return {CH:eval(h.slice(s,j)),i:i,j:j,raw:h}; }
const cur=parse(P), bak=parse(B);
if(cur.CH.some(function(c){return c[0]==='三沙卫视';})){ console.log('已有三沙，无需恢复'); process.exit(0); }
const ss=bak.CH.filter(function(c){return c[0]==='三沙卫视';});
cur.CH=ss.concat(cur.CH);
const txt='['+cur.CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
let h=cur.raw.slice(0,cur.i)+'var CH='+txt+cur.raw.slice(cur.j);
fs.writeFileSync(P, h.replace(/\n/g,'\r\n'),'utf8');
console.log('恢复三沙卫视，CH 条数 '+cur.CH.length);
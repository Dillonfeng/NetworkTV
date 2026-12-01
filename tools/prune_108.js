const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i);
let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j];
 if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;}
 if(c==='"'||c==="'"){inStr=true;q=c;continue;}
 if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
let CH=eval(n.slice(s,j));
const keep=['厦门卫视'];
const bad=[];
CH.forEach(function(c){
  if(String(c[5]).indexOf('183.237.95.108')<0) return;
  const list=String(c[5]).split('|').filter(function(u){return u && u.indexOf('183.237.95.108')<0;});
  if(list.length) c[5]=list.join('|');
  else if(keep.indexOf(c[0])<0){ bad.push(c[0]); c[5]=''; }
});
CH=CH.filter(function(c){return String(c[5]).length>0 || c[0]==='厦门卫视';});
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('删除条目: '+bad.join(', '));
console.log('CH 条数 '+CH.length);
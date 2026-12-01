const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
const names=['深圳卫视','广东珠江','广东新闻','广东体育'];
CH.forEach(function(c){ if(names.indexOf(c[0])<0)return; c[5]=String(c[5]).split('|').filter(function(u){ return u.indexOf('183.237.95.108')<0 && u.indexOf('112.27.5.218:9901/tsfile/live/faacts/0126')<0; }).join('|'); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('已回滚');
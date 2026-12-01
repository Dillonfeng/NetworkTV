const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let n=fs.readFileSync(P,'utf8').replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j)); const names=CH.map(c=>c[0]);
const cities=['惠州','中山','东莞','佛山','珠海','江门','梅州','汕头','湛江','肇庆','清远','韶关','河源','潮州','揭阳','云浮','茂名','阳江','汕尾','深圳','广州','广东'];
cities.forEach(c=>{ const hits=names.filter(x=>x.indexOf(c)>=0); console.log(c+' ('+hits.length+'): '+hits.slice(0,12).join(' / ')); });
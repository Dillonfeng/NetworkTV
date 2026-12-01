const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let n=fs.readFileSync(P,'utf8').replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
console.log('样例CCTV-1:'); console.log(JSON.stringify(CH.find(c=>c[0]==='CCTV-1'),null,1));
console.log('样例广东珠江:'); console.log(JSON.stringify(CH.find(c=>c[0]==='广东珠江'),null,1));
console.log('样例中山综合:'); console.log(JSON.stringify(CH.find(c=>c[0]==='中山综合'),null,1));
const names=CH.map(c=>c[0]);
['贵港','平南','广西公共','广西新闻','广西综艺','广西都市','农林卫视','中国教育1','卡酷动漫','广东影视','深圳卫视','广东卫视'].forEach(k=>{
 console.log('包含"'+k+'": '+(names.filter(x=>x.indexOf(k)>=0).join(',')||'无'));
});
const fs=require('fs');
const ROOT='G:\\Home PC\\NetworkTV';
const r=JSON.parse(fs.readFileSync(ROOT+'\\data\\health_retest.json','utf8'));
const still=r.filter(x=>!(x.vid2&&x.f2>3));
const names=[...new Set(still.map(x=>x.name))];
fs.writeFileSync(ROOT+'\\data\\verify_names.json',JSON.stringify({names,urls:still.map(x=>({n:x.name,u:x.url}))},null,1),'utf8');
console.log(names.length); names.forEach(n=>console.log(n));
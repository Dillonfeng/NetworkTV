const fs=require('fs');
const KW=/惠州|东莞|佛山|珠海|江门|梅州|汕头|湛江|肇庆|清远|韶关|河源|潮州|揭阳|云浮|茂名|阳江/;
for(const f of ['_cand2_keep.json','_cand3_keep.json','_cand2_probe.json','_cand3_probe3.json']){
  let j; try{ j=JSON.parse(fs.readFileSync('G:\\Home PC\\NetworkTV\\data\\'+f,'utf8')); }catch(e){ console.log(f+' skip '+e.message); continue; }
  const arr = Array.isArray(j)? j : (j.items||j.results||j.keep||Object.values(j).find(Array.isArray)||[]);
  const hits = arr.filter(x=>{ const n=(x.title||x.name||''); return KW.test(n); });
  console.log('== '+f+' 条目='+arr.length+' 命中='+hits.length);
  hits.forEach(h=>{ console.log('  ['+(h.title||h.name)+'] '+(h.url||h.src||'')+'  '+(h.ok!==undefined?'ok='+h.ok:'')+(h.kbps?' kbps='+h.kbps:'')+(h.w?' '+h.w+'x'+h.h:'')+(h.result?' '+h.result:'')); });
}
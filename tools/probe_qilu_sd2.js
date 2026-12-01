// 枚举 qilu.php 山东地市 id（第二轮，扩大后缀）
const fs=require('fs');
const PRE='http://1.94.31.214/php/qilu.php?id=';
const city=['jn','jinan','zb','zibo','zz','zaozhuang','jy','jining','jn2','ta','taian','ly','linyi','lc','liaocheng','bz','binzhou','rz','rizhao','wh','weihai','dz','dezhou','dzh','jnw','lyn','rzs','wht','zbw','jnt'];
const suf=['xwzh','zh','xw','gg','ggzh','jjsh','jj','sh','kj','ys','wl','wj','ty','et','zhpd','xwpd','pd','df','zh1','1','2'];
const seen=new Set(); const ids=[];
city.forEach(function(c){ suf.forEach(function(s){ const id=c+s; if(!seen.has(id)){seen.add(id);ids.push(id);} }); });
async function chk(id){
  try{
    const ctl=new AbortController(); const to=setTimeout(function(){ctl.abort()},3500);
    const r=await fetch(PRE+id,{signal:ctl.signal,redirect:'manual'});
    clearTimeout(to);
    const loc=r.headers.get('location');
    if(r.status===302 && loc) return {id:id,loc:loc};
    return null;
  }catch(e){ return null; }
}
(async function(){
  const q=ids.slice(); const out=[]; let done=0;
  const W=Array.from({length:8},async function(){
    while(q.length){
      const id=q.shift(); const r=await chk(id); done++;
      if(r) out.push(r);
      if(done%80===0) console.log('进度 '+done+'/'+ids.length+' 命中 '+out.length);
    }
  });
  await Promise.all(W);
  out.sort(function(a,b){return a.id<b.id?-1:1});
  fs.writeFileSync('G:/Home PC/NetworkTV/data/qilu_sd2.json',JSON.stringify(out,null,1));
  console.log('--- 命中 '+out.length+' / '+ids.length);
  out.forEach(function(o){ console.log(o.id+' => '+o.loc.split('?')[0]); });
})();
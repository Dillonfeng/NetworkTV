// 枚举 qilu.php 直播 id
const fs=require('fs');
const PRE=['http://1.94.31.214/php/qilu.php?id='];
const cities=['jn','zz','dy','yt','wf','jn2','ta','linyi','dz','lc','bz','hz','rz','wh','zb','jining','liaocheng','binzhou','heze','rizhao','weihai','zibo','taian','zaozhuang','dongying','dezhou'];
const c2=['jn','zz','dy','wf','ta','ly','dz','lc','bz','hz','rz','wh','zb','jy','liyi','dezhou','zb2'];
const suf=['xwzh','jjsh','ggzh','ys','xwpd','zhpd','kjzh','xw','zh','jj','gg'];
const ids=[];
c2.forEach(function(c){ suf.forEach(function(s){ ids.push(c+s); }); });
['wfxwzh','wfqzzh','wfjjsh','wfggzh','wfkjjh','wfwhly','dyxwzh','dyjjsh','dyggzh','dykjzh','dztv','dzggzh','dz2','hztv1','hztv2','hztv3','yantai','yantai1','yantai2'].forEach(function(x){ ids.push(x); });
async function chk(id){
  try{
    const ctl=new AbortController(); const to=setTimeout(function(){ctl.abort()},5000);
    const r=await fetch(PRE[0]+id,{signal:ctl.signal,redirect:'manual'});
    clearTimeout(to);
    const loc=r.headers.get('location');
    if(r.status===302 && loc) return {id:id,loc:loc};
    return null;
  }catch(e){ return null; }
}
(async()=>{
  const uniq=Array.from(new Set(ids));
  const out=[]; const q=uniq.slice();
  const W=Array.from({length:10},async function(){
    while(q.length){ const id=q.shift(); const r=await chk(id); if(r){ out.push(r); } }
  });
  await Promise.all(W);
  out.sort(function(a,b){return a.id<b.id?-1:1});
  fs.writeFileSync('G:/Home PC/NetworkTV/data/qilu_ids.json',JSON.stringify(out,null,1));
  console.log('命中 '+out.length+' / '+uniq.length);
  out.forEach(function(o){ console.log(o.id+' => '+o.loc.split('?')[0]); });
})();
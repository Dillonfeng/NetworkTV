// 全量扫 litenews orgid，看这个第三方平台到底覆盖哪些省/市/县
const https=require('https'), fs=require('fs');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function one(id){
  return new Promise(res=>{
    const u='https://app.litenews.cn/v1/app/play/tv/live?orgid='+id;
    const rq=https.get(u,{headers:{'User-Agent':UA,'Referer':'http://www.qwmedia.cn/tv.html?tv'},timeout:6000},r=>{
      let d=''; r.setEncoding('utf8'); r.on('data',c=>d+=c);
      r.on('end',()=>{
        try{
          const j=JSON.parse(d);
          const a=(j.data||[])[0];
          if(a && a.name) res({id, name:a.name, state:a.state==null?'':a.state, stream:a.stream||''});
          else res(null);
        }catch(e){ res(null); }
      });
    });
    rq.on('timeout',()=>{try{rq.destroy();}catch(e){} res(null);});
    rq.on('error',()=>res(null));
  });
}
(async()=>{
  const ids=[]; for(let i=1;i<=700;i++) ids.push(i);
  const out=[]; const CONC=14;
  for(let i=0;i<ids.length;i+=CONC){
    const batch=ids.slice(i,i+CONC);
    const rs=await Promise.all(batch.map(one));
    rs.forEach(x=>{ if(x){ out.push(x); process.stdout.write('.'); } });
  }
  fs.writeFileSync('G:/Home PC/NetworkTV/tools/_litenews_full.json', JSON.stringify(out,null,1));
  console.log('\nTOTAL ' + out.length);
  const PROV={山东:['济南','青岛','淄博','枣庄','东营','烟台','潍坊','济宁','泰安','威海','日照','临沂','德州','聊城','滨州','菏泽','莱芜','章丘','长清','平阴','济阳','商河','历城'],
              河南:['郑州','开封','洛阳','平顶山','安阳','鹤壁','新乡','焦作','濮阳','许昌','漯河','三门峡','南阳','商丘','信阳','周口','驻马店','济源','延津','陕州','中牟','巩义','兰考','滑县','长垣','永城','固始','鹿邑','项城','邓州'],
              河北:['石家庄','唐山','秦皇岛','邯郸','邢台','保定','张家口','承德','沧州','廊坊','衡水'],
              江苏:['南京','无锡','徐州','常州','苏州','南通','连云港','淮安','盐城','扬州','镇江','泰州','宿迁'],
              安徽:['合肥','芜湖','蚌埠','淮南','马鞍山','淮北','铜陵','安庆','黄山','滁州','阜阳','宿州','六安','亳州','池州','宣城'],
              广东:['广州','深圳','珠海','汕头','佛山','韶关','湛江','肇庆','江门','茂名','惠州','梅州','汕尾','河源','阳江','清远','东莞','中山','潮州','揭阳','云浮']};
  const stat={};
  for(const x of out){
    let hit='其它';
    for(const p in PROV){ if(PROV[p].some(k=>x.name.includes(k))){ hit=p; break } }
    stat[hit]=(stat[hit]||0)+1;
  }
  console.log('PROVINCE ' + JSON.stringify(stat));
  console.log('SAMPLE');
  out.slice(0,60).forEach(x=>console.log('  '+x.id+' | '+x.name+' | state='+x.state));
})();
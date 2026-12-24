const fs=require('fs');
const j=JSON.parse(fs.readFileSync(__dirname+'/_cloud_sources.json','utf8'));
const re=/县|永城|巩义|新郑|荥阳|登封|新密|长垣|偃师|舞钢|林州|沁阳|孟州|卫辉|辉县|禹州|长葛|义马|灵宝|邓州|汝州|项城|济源|固始|鹿邑|兰考|滑县|内黄|民权|虞城|夏邑|柘城|宁陵|睢县|梁园|睢阳|汤阴/;
const ch=(j.channels||[]).filter(x=>(x.provs||[]).some(p=>/河南/.test(p)) && re.test(x.name));
const list=[];
ch.forEach(x=>{
  (x.sources||[]).forEach(s=>{ if(/^https?:\/\//.test(s.src)) list.push({name:x.name, url:s.src}); });
});
fs.writeFileSync(__dirname+'/_hn_county_all.json',JSON.stringify(list,null,0));
console.log('清单条数 '+list.length);
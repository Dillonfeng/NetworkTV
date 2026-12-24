const fs=require('fs');
const j=JSON.parse(fs.readFileSync(__dirname+'/_cloud_sources.json','utf8'));
const ch=(j.channels||[]).filter(x=>(x.provs||[]).some(p=>/河南/.test(p)));
console.log('河南频道总数',ch.length);
const county=ch.filter(x=>/县|永城|巩义|新郑|荥阳|登封|新密|长垣|偃师|舞钢|林州|沁阳|孟州|卫辉|辉县|禹州|长葛|义马|灵宝|邓州|汝州|项城|济源|固始|鹿邑|兰考|滑县|内黄|民权|虞城|夏邑|柘城|宁陵|睢县|梁园|睢阳|汤阴/.test(x.name));
console.log('\n县级/区级候选',county.length);
county.forEach(x=>{
  const srcs=(x.sources||[]).map(s=>s.src);
  console.log('  '+x.name+' | id='+x.id+' | '+srcs.join('  ;  '));
});
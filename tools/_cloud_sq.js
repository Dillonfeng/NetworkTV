const fs=require('fs');
const j=JSON.parse(fs.readFileSync(__dirname+'/_cloud_sources.json','utf8'));
const ch=j.channels||[];
console.log('总频道',ch.length);
const hit=ch.filter(x=>/睢县|永城|商丘|虞城|夏邑|民权|柘城|宁陵|梁园|睢阳/.test(x.name));
console.log('商丘系命中',hit.length);
hit.forEach(x=>{
  const keys=Object.keys(x).join(',');
  console.log('\n--- '+x.name+' id='+x.id+' keys='+keys);
  console.log(JSON.stringify(x).slice(0,600));
});
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const FF='G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const D='C:/Users/fhaiy/AppData/Local/Doubao/User Data/Profile 2/.doubao/agent_mode/workspace/.sessions/38455496312682498/agents/m_0cwewdj8B8p/'+(process.argv[2]||'fg2');
const from=+(process.argv[3]||1000), to=+(process.argv[4]||1111);
const all=Array.from({length:to-from+1},(_,i)=>String(from+i).padStart(4,'0'));
// placeholder
const ph=path.join(D,'_ph.jpg');
if(!fs.existsSync(ph)){
  const ch=spawn(FF,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=black:s=320x180','-frames:v','1','-update','1','-y',ph],{windowsHide:true});
  ch.on('exit',()=>{});
}else{
  for(const pid of all){const f=path.join(D,`g_${pid}.jpg`);if(!fs.existsSync(f))fs.copyFileSync(ph,f);}
}
function prep(range,sub){
  const dir=path.join(D,sub);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  range.forEach((pid,i)=>fs.copyFileSync(path.join(D,`g_${pid}.jpg`),path.join(dir,String(i).padStart(3,'0')+'.jpg')));
  return dir;
}
function tile(dir,out,rows){
  return new Promise(res=>{
    const ch=spawn(FF,['-hide_banner','-loglevel','error','-framerate','1','-i',path.join(dir,'%3d.jpg'),'-filter_complex',`tile=6x${rows}:margin=2:padding=2`,'-frames:v','1','-y',out],{windowsHide:true});
    ch.on('exit',c=>res(c));setTimeout(()=>{try{ch.kill()}catch{};res('t')},15000);
  });
}
(async()=>{
  for(const pid of all){const f=path.join(D,`g_${pid}.jpg`);if(!fs.existsSync(f))fs.copyFileSync(ph,f);}
  const half=Math.ceil(all.length/2);
  const a=all.slice(0,half), b=all.slice(half);
  const da=prep(a,'a'), db=prep(b,'b');
  console.log('a', await tile(da,path.join(D,'sheet_a.jpg'),Math.ceil(a.length/6)));
  console.log('b', await tile(db,path.join(D,'sheet_b.jpg'),Math.ceil(b.length/6)));
})();

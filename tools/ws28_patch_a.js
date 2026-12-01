const fs=require('fs');
const root='G:\\Home PC\\NetworkTV\\';
// 备份
for(const f of ['tv_ui.html','main.js']){
  const b=fs.readFileSync(root+f);
  fs.writeFileSync(root+f+'.bak29',b);
}
// tv_ui.html: TR_HOSTS 加入 112.27
let ui=fs.readFileSync(root+'tv_ui.html','utf8').replace(/\r\n/g,'\n');
const anchor1='"183.237.95.108"';
if(ui.indexOf(anchor1)!==ui.lastIndexOf(anchor1)) throw new Error('host anchor not unique in ui');
ui=ui.replace(anchor1, '"183.237.95.108","112.27.5.218"');
if(!ui.includes('"112.27.5.218"')) throw new Error('ui insert fail');
fs.writeFileSync(root+'tv_ui.html',ui);

// main.js: hevcHost 正则补 112.27，走重编码降码率分支
let mj=fs.readFileSync(root+'main.js','utf8').replace(/\r\n/g,'\n');
const re=/\/mgtv\\\.com\|122\.55\.252\.134\|111\.59\.24\.227\|hebyun\\\.com\\\.cn\//;
const m=mj.match(re);
if(!m) throw new Error('hevcHost regex not found');
if(mj.split(m[0]).length!==2) throw new Error('regex not unique');
mj=mj.replace(m[0], m[0].slice(0,-1)+'|112\\.27\\.5\\.218/');
if(!mj.includes('112\\.27\\.5\\.218')) throw new Error('main insert fail');
fs.writeFileSync(root+'main.js',mj);
console.log('A patched OK');
console.log('ui host line:', ui.match(/var TR_HOSTS=\[[^\]]*\]/)[0].slice(0,160));
console.log('main regex:', mj.match(/const hevcHost = \/[^;]*/)[0]);

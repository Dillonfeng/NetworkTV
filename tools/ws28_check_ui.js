const fs=require('fs'),path=require('path'),os=require('os');
const html=fs.readFileSync('G:\\Home PC\\NetworkTV\\tv_ui.html','utf8');
const re=/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g;
let m,code='',n=0;
while((m=re.exec(html))){code+='\n;// block '+(++n)+'\n'+m[1];}
const tmp=path.join(os.tmpdir(),'ui_inline_check.js');
fs.writeFileSync(tmp,code);
console.log('blocks',n,'chars',code.length);
require('child_process').spawnSync('node',['--check',tmp],{stdio:'inherit'});

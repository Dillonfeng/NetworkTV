const fs=require('fs');
const lines=fs.readFileSync(require('path').join(__dirname,'..','tv_ui.html'),'utf8').split(/\r?\n/);
const s=lines.findIndex(l=>/^var CH=\[/.test(l.trim()));
let e=-1;
for(let i=s+1;i<lines.length;i++){ if(lines[i]==='];'){ e=i; break; } }
console.log('CH 起始行',s+1,'结束行',e+1,'该行内容=['+lines[e]+']');
const body=lines.slice(s,e+1).join('\n');
const inner=body.replace(/^var CH=/,'').replace(/;\s*$/,'');
const CH=new Function('return '+inner+';')();
console.log('解析成功，频道数 =',CH.length);
const bad=CH.filter(x=>!Array.isArray(x)||x.length<6||typeof x[0]!=='string');
console.log('异常条目 =',bad.length, bad.length?JSON.stringify(bad.slice(0,3)):'');
console.log('最后 3 条:',JSON.stringify(CH.slice(-3)));
console.log('河南条目数 =',CH.filter(x=>x[2]==='河南').length);
console.log('郑州:',JSON.stringify(CH.filter(x=>/郑州/.test(x[0])).map(x=>x[0])));
console.log('商丘:',JSON.stringify(CH.filter(x=>/商丘/.test(x[0])).map(x=>x[0])));
console.log('安阳:',JSON.stringify(CH.filter(x=>/安阳/.test(x[0])).map(x=>x[0])));
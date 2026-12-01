const asar=require('@electron/asar');
const t=asar.extractFile('G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar','tv_ui.html').toString();
const a=t.indexOf('var CH=['), start=a+7;
let depth=0,inStr=false,esc=false,end=-1;
for(let i=start;i<t.length;i++){const c=t[i];
 if(inStr){if(esc){esc=false;continue}if(c==='\\'){esc=true;continue}if(c==='"')inStr=false;continue}
 if(c==='"'){inStr=true;continue}
 if(c==='[')depth++;else if(c===']'){depth--;if(depth===0){end=i;break}}}
const arr=eval(t.slice(start,end+1));
console.log('pkg channels',arr.length,'first',arr[0][0],'last',arr[arr.length-1][0],'holes',arr.filter(x=>!x).length);
const st={};arr.forEach(r=>st[r[2]]=(st[r[2]]||0)+1);
console.log('山东',st['山东'],'海南',st['海南'],'卫视',st['卫视'],'央视',st['央视']);

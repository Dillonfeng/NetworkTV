const asar=require('@electron/asar');
const fs=require('fs');
const t=asar.extractFile('G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar','tv_ui.html').toString();
console.log('pkg len',t.length,'asp patch',t.includes('function aspApply'),'640 rule',t.includes('vw===640'));
// 统计 4:3 帧频道
const scan=JSON.parse(fs.readFileSync('G:/Home PC/NetworkTV/data/aspect_scan.json','utf8'));
const sq=scan.filter(r=>r.w&&r.h&&Math.abs(r.w/r.h-4/3)<0.09);
console.log('scanned',scan.length,'4:3帧',sq.length);
const bad=scan.filter(r=>!r.w);
console.log('探测失败',bad.length,bad.map(b=>b.name+'('+b.note+')').join(' '));
console.log('--- 4:3帧清单 ---');
console.log(sq.map(r=>`${r.name}[${r.cat}] ${r.w}x${r.h}`).join('\n'));

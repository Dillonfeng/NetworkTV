const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const oldBlock="  var FORCE_SRC={'CCTV-10':0,'CCTV-11':1,'CCTV-14':0,'CCTV-15':1,'CCTV-1':0,'CCTV-13':0,'CCTV-17':0};\r\n  if(FORCE_SRC[c[0]]!==undefined&&urls.length>FORCE_SRC[c[0]]){ console.log('[probe] 固定最优源 #'+(FORCE_SRC[c[0]]+1)+' '+urls[FORCE_SRC[c[0]]]); return Promise.resolve(FORCE_SRC[c[0]]); }";
if(t.indexOf(oldBlock)<0){ console.log("块未找到"); process.exit(1); }
const nb="  var FORCE_SRC={'CCTV-10':'tsfile/live/1022_1','CCTV-11':'tsfile/live/0011_1','CCTV-14':'tsfile/live/1096_1','CCTV-15':'tsfile/live/0015_1','CCTV-1':'tsfile/live/1013_1','CCTV-13':'tsfile/live/1025_1','CCTV-17':'tsfile/live/1028_1'};\r\n  var _fk=FORCE_SRC[c[0]];\r\n  if(_fk){ for(var _fi=0;_fi<urls.length;_fi++){ if(urls[_fi].indexOf(_fk)>=0){ console.log('[probe] 固定最优源 #'+(_fi+1)+' '+urls[_fi]); return Promise.resolve(_fi); } } }";
t=t.replace(oldBlock,nb);
fs.writeFileSync(p,t,"utf8");
console.log("ok");
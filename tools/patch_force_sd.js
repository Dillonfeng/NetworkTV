const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const anchor="function chooseSrc(c){\r\n  var urls=srcList(c[5]);";
if(t.indexOf(anchor)<0){ console.log("锚点未找到"); process.exit(1); }
const inject=anchor+"\r\n  // 降码率兜底：这几个央视频道在主源(183 高码率)带宽不足必卡，强制优先 110 节点的 SD 源(走转码)\r\n  var FORCE_SD={'CCTV-10':0,'CCTV-11':0,'CCTV-14':0,'CCTV-15':0};\r\n  if(FORCE_SD[c[0]]!==undefined&&urls.length>FORCE_SD[c[0]]){ console.log('[probe] 降码率兜底 强制 #'+(FORCE_SD[c[0]]+1)+' '+urls[FORCE_SD[c[0]]]); return Promise.resolve(FORCE_SD[c[0]]); }";
t=t.replace(anchor,inject);
fs.writeFileSync(p,t,"utf8");
console.log("ok");
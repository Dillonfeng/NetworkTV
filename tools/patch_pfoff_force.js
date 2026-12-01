const fs=require("fs");
let m=fs.readFileSync("G:/Home PC/NetworkTV/main.js","utf8");
const anchor="function prefetchSegments(originalText, baseUrl) {\r\n  PF.segs = parseSegsWithDur(originalText, baseUrl);";
if(m.indexOf(anchor)<0){ console.log("main 锚点未找到"); process.exit(1); }
const inj="function prefetchSegments(originalText, baseUrl) {\r\n  // 183 两节点是单连接吃满带宽的 tsfile 源：预取会抢当前分片带宽，实测关闭后 fps 由 11→25\r\n  if(/183\\.239\\.248\\.218|183\\.237\\.95\\.108/.test(String(baseUrl))){ PF.segs=[]; PF.playServed=false; return; }\r\n  PF.segs = parseSegsWithDur(originalText, baseUrl);";
m=m.replace(anchor,inj);
fs.writeFileSync("G:/Home PC/NetworkTV/main.js",m,"utf8");
let t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
const a2="function chooseSrc(c){\r\n  var urls=srcList(c[5]);";
if(t.indexOf(a2)<0){ console.log("ui 锚点未找到"); process.exit(1); }
const inj2=a2+"\r\n  // 央视 10/11/14/15：按实测速度固定最优源（183.237.95.108 的 1022/1096/1026 约1.3-1.45x，183.239.248.218 的 0011 约1.2x）\r\n  var FORCE_SRC={'CCTV-10':0,'CCTV-11':1,'CCTV-14':0,'CCTV-15':0};\r\n  if(FORCE_SRC[c[0]]!==undefined&&urls.length>FORCE_SRC[c[0]]){ console.log('[probe] 固定最优源 #'+(FORCE_SRC[c[0]]+1)+' '+urls[FORCE_SRC[c[0]]]); return Promise.resolve(FORCE_SRC[c[0]]); }";
t=t.replace(a2,inj2);
fs.writeFileSync("G:/Home PC/NetworkTV/tv_ui.html",t,"utf8");
console.log("patched");
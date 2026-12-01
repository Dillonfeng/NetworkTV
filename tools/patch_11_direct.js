const fs=require("fs");
const p="E:/Home PC/NetworkTV/main.js";
let m=fs.readFileSync(p,"utf8");
const a="const viaProxy = /183\\.239\\.248\\.218|218\\.13\\.138\\.139/.test(url);";
if(m.indexOf(a)<0){console.log("锚点缺失");process.exit(1);}
m=m.replace(a,"const viaProxy = /183\\.239\\.248\\.218|218\\.13\\.138\\.139/.test(url) && !/tsfile\\/live\\/0011_1/.test(url); // 0011 走转码时不能用本机 proxy，代理会拖坏 m3u8（ffmpeg 直连实测 30s 出片）");
fs.writeFileSync(p,m,"utf8");
console.log("ok");
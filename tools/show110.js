const fs=require("fs");
const t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
const i=t.indexOf("var CH=[[");
const seg=t.slice(i,i+30000);
const m=Array.from(seg.matchAll(/http:\/\/110\.72\.84\.(44|64)[^"\]]*/g)).map(function(x){return x[0];});
console.log("110 源共 "+m.length);
console.log(Array.from(new Set(m)).slice(0,10).join("\n"));
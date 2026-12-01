const fs=require("fs");
const p="G:/Home PC/NetworkTV/main.js";
let t=fs.readFileSync(p,"utf8");
t=t.replace("    console.log('[rz] dbg list=' + (j && j.length) + ' first=' + String((j && j[0] && j[0].channel_stream && j[0].channel_stream[0] && j[0].channel_stream[0].m3u8) || '').slice(0, 80) + ' c=' + c);\r\n","");
t=t.replace("      if (x.audio_only) continue;","      if (x.audio_only === 1 || x.audio_only === '1' || x.audio_only === true) continue;");
fs.writeFileSync(p,t,"utf8");
console.log("fixed audio_only, has dbg=" + (t.indexOf("[rz] dbg")>=0));
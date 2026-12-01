const fs=require("fs");
const p="G:/Home PC/NetworkTV/main.js";
let t=fs.readFileSync(p,"utf8");
const a="    let hit = null;";
const b="    let hit = null;\r\n    console.log('[rz] dbg list=' + (j && j.length) + ' first=' + String((j && j[0] && j[0].channel_stream && j[0].channel_stream[0] && j[0].channel_stream[0].m3u8) || '').slice(0, 80) + ' c=' + c);";
if(t.indexOf("[rz] dbg")<0){ t=t.replace(a,b); fs.writeFileSync(p,t,"utf8"); console.log("dbg added"); } else console.log("dbg exists");
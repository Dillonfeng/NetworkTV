const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
console.log(t.slice(87600,88120).replace(/\s+/g,' '));

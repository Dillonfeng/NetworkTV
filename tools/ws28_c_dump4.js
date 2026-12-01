const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
console.log(t.slice(47400,49600).replace(/\s+/g,' '));

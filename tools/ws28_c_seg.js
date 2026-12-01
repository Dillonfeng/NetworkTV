const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
fs.writeFileSync(path.join(__dirname,'c_seg_algo.js'),t.slice(46000,52000));
fs.writeFileSync(path.join(__dirname,'c_seg_dec.js'),t.slice(86000,92000));
console.log('algo 46000-52000, dec 86000-92000');

const fs=require('fs');
const M='G:/Home PC/NetworkTV/main.js';
let t=fs.readFileSync(M,'utf8');
const o="      '-user_agent', UA,\r\n      '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1',\r\n";
const n="      '-user_agent', UA,\r\n      ...(/1\\.94\\.31\\.214/.test(url) ? [] : ['-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1']),\r\n";
if(t.indexOf(n)>=0){ console.log('已改'); process.exit(0); }
if(t.indexOf(o)<0){ console.log('锚点未找到'); process.exit(1); }
t=t.replace(o,n);
fs.writeFileSync(M,t,'utf8');
console.log('reconnect 条件化完成');
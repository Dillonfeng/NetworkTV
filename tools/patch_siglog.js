const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/main.js';
let main = fs.readFileSync(F, 'utf8');
const oldStr =
`    proc.on('exit', (code) => {
      s.dead = true;
      if (code && code !== 0) log('[tr] ffmpeg exit=' + code + ' retry=' + s.retries + ' ' + url.slice(0, 60) + ' :: ' + stderr.slice(-300).replace(/\\s+/g, ' '));
      else log('[tr] ffmpeg eof code=' + code + ' retry=' + s.retries + ' ' + url.slice(0, 60));
      scheduleRestart();
    });`;
const newStr =
`    proc.on('exit', (code, signal) => {
      s.dead = true;
      if (code && code !== 0) log('[tr] ffmpeg exit=' + code + ' sig=' + (signal || 'none') + ' retry=' + s.retries + ' ' + url.slice(0, 60) + ' :: ' + stderr.slice(-300).replace(/\\s+/g, ' '));
      else log('[tr] ffmpeg eof code=' + code + ' sig=' + (signal || 'none') + ' retry=' + s.retries + ' ' + url.slice(0, 60));
      scheduleRestart();
    });`;
if (main.indexOf(oldStr) === -1) { console.error('MISS'); process.exit(1); }
main = main.replace(oldStr, newStr);
fs.writeFileSync(F, main, 'utf8');
console.log('signal log patched');

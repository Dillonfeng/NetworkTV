const fs = require('fs');
const ROOT = 'G:/Home PC/NetworkTV';
let main = fs.readFileSync(ROOT + '/main.js', 'utf8');

const oldBlock = `  const proc = spawn(ffmpegPath(), args, { windowsHide: true });
  const s = { id, url, proc, dir, playlist, lastUsed: Date.now(), dead: false };
  proc.on('error', (e) => { s.dead = true; console.error('[tr] ffmpeg error:', e.message); });
  proc.on('exit', () => { s.dead = true; });
  trSessions.set(id, s);
  return s;`;

const newBlock = `  const proc = spawn(ffmpegPath(), args, { windowsHide: true });
  const s = { id, url, proc, dir, playlist, lastUsed: Date.now(), dead: false };
  let stderr = '';
  proc.stderr.on('data', d => { stderr += d; if (stderr.length > 4000) stderr = stderr.slice(-4000); });
  proc.on('error', (e) => { s.dead = true; log('[tr] ffmpeg spawn error: ' + e.message + ' ' + url.slice(0, 60)); });
  proc.on('exit', (code) => {
    s.dead = true;
    if (code && code !== 0) log('[tr] ffmpeg exit=' + code + ' ' + url.slice(0, 60) + ' :: ' + stderr.slice(-300).replace(/\\s+/g, ' '));
    setTimeout(() => { if (trSessions.get(id) === s) stopTrSession(id); }, 3000);
  });
  trSessions.set(id, s);
  return s;`;

if (!main.includes(oldBlock)) { console.error('main.js block not found'); process.exit(1); }
main = main.replace(oldBlock, newBlock);
fs.writeFileSync(ROOT + '/main.js', main, 'utf8');
console.log('main.js patched: exit recycle + stderr log');

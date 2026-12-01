const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/main.js';
let main = fs.readFileSync(F, 'utf8');
const oldStr =
`  function scheduleRestart() {
    if (s.stopped) return;
    if (s.retries >= 5) { setTimeout(() => { if (trSessions.get(id) === s) stopTrSession(id); }, 1000); return; }
    s.retries++;
    setTimeout(() => {
      if (s.stopped || trSessions.get(id) !== s) return;
      if (Date.now() - s.lastUsed > 120000) { stopTrSession(id); return; }
      try { spawnProc(); } catch (e) { log('[tr] respawn fail: ' + e.message); stopTrSession(id); }
    }, 1500);
  }`;
const newStr =
`  function scheduleRestart() {
    if (s.stopped || s.restartScheduled) return;
    s.restartScheduled = true;
    if (s.retries >= 5) { setTimeout(() => { if (trSessions.get(id) === s) stopTrSession(id); }, 1000); return; }
    s.retries++;
    setTimeout(() => {
      s.restartScheduled = false;
      if (s.stopped || trSessions.get(id) !== s) return;
      if (Date.now() - s.lastUsed > 120000) { stopTrSession(id); return; }
      try { spawnProc(); } catch (e) { log('[tr] respawn fail: ' + e.message); stopTrSession(id); }
    }, 1500);
  }`;
if (main.indexOf(oldStr) === -1) { console.error('MISS'); process.exit(1); }
main = main.replace(oldStr, newStr);
fs.writeFileSync(F, main, 'utf8');
console.log('dedup restart schedule patched');

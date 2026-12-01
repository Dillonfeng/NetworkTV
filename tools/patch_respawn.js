const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/main.js';
let main = fs.readFileSync(F, 'utf8');
const changes = [];
function rep(name, oldStr, newStr) {
  if (main.indexOf(oldStr) === -1) { console.error('MISS', name); process.exit(1); }
  if (main.split(oldStr).length - 1 > 1) { console.error('DUP', name); process.exit(1); }
  main = main.replace(oldStr, newStr);
  changes.push(name);
}

// 1) stopTrSession 置 stopped 标志，目录判空
rep('stopTrSession',
`function stopTrSession(id) {
  const s = trSessions.get(id);
  if (!s) return;
  trSessions.delete(id);
  try { if (s.proc && !s.proc.killed) s.proc.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(s.dir, { recursive: true, force: true }); } catch (e) {}
}`,
`function stopTrSession(id) {
  const s = trSessions.get(id);
  if (!s) return;
  s.stopped = true;
  trSessions.delete(id);
  try { if (s.proc && !s.proc.killed) s.proc.kill('SIGKILL'); } catch (e) {}
  try { if (s.dir) fs.rmSync(s.dir, { recursive: true, force: true }); } catch (e) {}
}`);

// 2) 重构 ensureTrSession：重连参数 + 异常退出自动重启
rep('ensureTrSession',
`function ensureTrSession(url) {
  for (const s of trSessions.values()) {
    if (s.url === url && !s.dead) { s.lastUsed = Date.now(); return s; }
  }
  const id = 'tr' + (++trCounter) + '_' + Date.now().toString(36);
  const dir = path.join(TR_ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  const seg = path.join(dir, 'seg%03d.ts');
  const playlist = path.join(dir, 'index.m3u8');
  const hevcHost = /mgtv\\.com|122\\.55\\.252\\.134|111\\.59\\.24\\.227|hebyun\\.com\\.cn|124\\.165\\.251\\.82/.test(url) || HEVC_URLS.has(url);
  const vArgs = hevcHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : ['-c:v', 'copy'];
  const args = [
    '-hide_banner', '-loglevel', 'error',
    '-user_agent', UA,
    '-analyzeduration', '2M', '-probesize', '2M',
    '-fflags', '+genpts',
    '-i', url,
    '-map', '0:v?', '-map', '0:a?',
    ...vArgs,
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
    '-f', 'hls', '-hls_time', '2', '-hls_list_size', '10',
    '-hls_flags', 'delete_segments+append_list+omit_endlist',
    '-hls_segment_filename', seg, playlist,
  ];
  const proc = spawn(ffmpegPath(), args, { windowsHide: true });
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
  return s;
}`,
`function ensureTrSession(url) {
  for (const s of trSessions.values()) {
    if (s.url === url && !s.dead) { s.lastUsed = Date.now(); return s; }
  }
  const id = 'tr' + (++trCounter) + '_' + Date.now().toString(36);
  const hevcHost = /mgtv\\.com|122\\.55\\.252\\.134|111\\.59\\.24\\.227|hebyun\\.com\\.cn|124\\.165\\.251\\.82/.test(url) || HEVC_URLS.has(url);
  const vArgs = hevcHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : ['-c:v', 'copy'];
  const s = { id, url, proc: null, dir: null, playlist: null, lastUsed: Date.now(), dead: false, stopped: false, retries: 0 };

  function spawnProc() {
    if (s.dir) { try { fs.rmSync(s.dir, { recursive: true, force: true }); } catch (e) {} }
    const dir = path.join(TR_ROOT, id + (s.retries > 0 ? '_r' + s.retries : ''));
    fs.mkdirSync(dir, { recursive: true });
    const seg = path.join(dir, 'seg%03d.ts');
    const playlist = path.join(dir, 'index.m3u8');
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-user_agent', UA,
      '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1',
      '-analyzeduration', '2M', '-probesize', '2M',
      '-fflags', '+genpts',
      '-i', url,
      '-map', '0:v?', '-map', '0:a?',
      ...vArgs,
      '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
      '-f', 'hls', '-hls_time', '2', '-hls_list_size', '10',
      '-hls_flags', 'delete_segments+append_list+omit_endlist',
      '-hls_segment_filename', seg, playlist,
    ];
    const proc = spawn(ffmpegPath(), args, { windowsHide: true });
    s.proc = proc; s.dir = dir; s.playlist = playlist; s.dead = false;
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d; if (stderr.length > 4000) stderr = stderr.slice(-4000); });
    proc.on('error', (e) => { log('[tr] ffmpeg spawn error: ' + e.message + ' ' + url.slice(0, 60)); scheduleRestart(); });
    proc.on('exit', (code) => {
      s.dead = true;
      if (code && code !== 0) log('[tr] ffmpeg exit=' + code + ' retry=' + s.retries + ' ' + url.slice(0, 60) + ' :: ' + stderr.slice(-300).replace(/\\s+/g, ' '));
      else log('[tr] ffmpeg eof code=' + code + ' retry=' + s.retries + ' ' + url.slice(0, 60));
      scheduleRestart();
    });
  }

  function scheduleRestart() {
    if (s.stopped) return;
    if (s.retries >= 5) { setTimeout(() => { if (trSessions.get(id) === s) stopTrSession(id); }, 1000); return; }
    s.retries++;
    setTimeout(() => {
      if (s.stopped || trSessions.get(id) !== s) return;
      if (Date.now() - s.lastUsed > 120000) { stopTrSession(id); return; }
      try { spawnProc(); } catch (e) { log('[tr] respawn fail: ' + e.message); stopTrSession(id); }
    }, 1500);
  }

  spawnProc();
  trSessions.set(id, s);
  return s;
}`);

fs.writeFileSync(F, main, 'utf8');
console.log('main patched changes=' + changes.length);

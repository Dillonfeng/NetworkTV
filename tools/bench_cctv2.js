const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const FFMPEG = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const URL = 'http://8.137.121.66:20241/631780532';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const BASE = path.join(os.tmpdir(), 'trbench');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function argsFor(mode, dir) {
  const seg = path.join(dir, 'seg%03d.ts');
  const pl = path.join(dir, 'index.m3u8');
  const v = mode === 'x264'
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease', '-g', '50', '-profile:v', 'high',
       '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : ['-c:v', 'copy'];
  return ['-hide_banner', '-loglevel', 'warning', '-user_agent', UA,
    '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1',
    '-analyzeduration', '2M', '-probesize', '2M', '-fflags', '+genpts',
    '-i', URL, '-map', '0:v?', '-map', '0:a?', ...v,
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
    '-f', 'hls', '-hls_time', '2', '-hls_list_size', '10',
    '-hls_flags', 'delete_segments+append_list+omit_endlist',
    '-hls_segment_filename', seg, pl];
}

async function run(mode) {
  const dir = path.join(BASE, mode);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const stderr = [];
  const t0 = Date.now();
  const proc = spawn(FFMPEG, argsFor(mode, dir), { windowsHide: true });
  proc.stderr.on('data', d => stderr.push(d.toString()));
  const curve = [];
  for (let i = 0; i < 15; i++) {
    await sleep(2000);
    const n = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.ts')).length : 0;
    curve.push(`${(Date.now() - t0) / 1000}s:${n}`);
  }
  try { proc.kill('SIGKILL'); } catch (e) {}
  await sleep(400);
  const err = stderr.join('').split('\n').filter(x => /error|invalid|stall|fail|Connection|Timed out|cannot/i.test(x)).slice(-4).join(' | ');
  console.log(`\n[${mode}] ${curve.join(' ')}`);
  if (err) console.log(`[${mode}] warn: ${err.slice(0, 300)}`);
}

(async () => {
  fs.rmSync(BASE, { recursive: true, force: true });
  await run('copy');
  await run('x264');
  fs.rmSync(BASE, { recursive: true, force: true });
})().catch(e => console.error(e));

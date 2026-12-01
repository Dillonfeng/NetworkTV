const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const FFMPEG = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const URL = 'http://125.65.94.91:12351/live';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const BASE = 'G:/Home PC/NetworkTV/data/_trtest';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function argsFor(scene, dir) {
  const seg = path.join(dir, 'seg%03d.ts');
  const pl = path.join(dir, 'index.m3u8');
  const a = ['-hide_banner', '-loglevel', 'error', '-user_agent', UA];
  if (scene !== 'noReconnect') a.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1');
  if (scene !== 'noProbe') a.push('-analyzeduration', '2M', '-probesize', '2M');
  a.push('-fflags', '+genpts', '-i', URL, '-map', '0:v?', '-map', '0:a?', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
    '-f', 'hls', '-hls_time', '2', '-hls_list_size', '10');
  if (scene !== 'noFlags') a.push('-hls_flags', 'delete_segments+append_list+omit_endlist');
  a.push('-hls_segment_filename', seg, pl);
  return a;
}

async function run(scene) {
  const dir = path.join(BASE, scene);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const stderr = [];
  const proc = spawn(FFMPEG, argsFor(scene, dir), { windowsHide: true });
  proc.stderr.on('data', d => stderr.push(d.toString()));
  await sleep(8000);
  try { proc.kill('SIGKILL'); } catch (e) {}
  await sleep(500);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.ts'));
  let pl = '';
  try { pl = fs.readFileSync(path.join(dir, 'index.m3u8'), 'utf8'); } catch (e) {}
  const segs = (pl.match(/\.ts/g) || []).length;
  console.log(`${scene.padEnd(12)} ts=${files.length} m3u8seg=${segs} err=${stderr.join('').slice(-160).replace(/\s+/g, ' ')}`);
}

(async () => {
  for (const s of ['full', 'noReconnect', 'noProbe', 'noFlags']) { await run(s); }
  fs.rmSync(BASE, { recursive: true, force: true });
})().catch(e => console.error(e));

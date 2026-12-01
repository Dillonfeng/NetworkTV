const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const FFMPEG = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const URL = 'http://8.137.121.66:20241/631780421';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const dir = path.join(os.tmpdir(), 'trtrace');
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const args = ['-hide_banner', '-loglevel', 'debug', '-user_agent', UA,
  '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-reconnect_at_eof', '1',
  '-i', URL, '-map', '0:v?', '-map', '0:a?', '-c:v', 'copy', '-c:a', 'aac',
  '-f', 'hls', '-hls_time', '2', '-hls_list_size', '5', '-hls_segment_filename', path.join(dir, 's%03d.ts'), path.join(dir, 'index.m3u8')];
const stderr = [];
const proc = spawn(FFMPEG, args, { windowsHide: true });
proc.stderr.on('data', d => stderr.push(d.toString()));
setTimeout(() => { try { proc.kill('SIGKILL'); } catch (e) {} }, 9000);
setTimeout(() => {
  const t = stderr.join('');
  const lines = t.split('\n').filter(x => /Location|302|602|200 |HTTP|reconnect|EOF|End of file|Invalid|Opening|hls|m3u8|seg/i.test(x));
  console.log(lines.slice(0, 40).join('\n'));
  fs.rmSync(dir, { recursive: true, force: true });
}, 9500);

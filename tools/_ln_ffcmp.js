// 对 final(media playlist) 直接跑 ffmpeg，看轨道识别
const http = require('http'), { spawnSync } = require('child_process'), path = require('path');
const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');
function get(u) {
  return new Promise(res => {
    http.get(u, { timeout: 12000 }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => res({ code: r.statusCode, body: d, loc: r.headers.location }));
    }).on('error', e => res({ err: e.message }));
  });
}
(async () => {
  const entry = 'http://127.0.0.1:8321/migu?pid=630291707';
  const r0 = await get(entry);
  const first = r0.body.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))[0];
  const final = new URL(first, entry).href;
  for (const [label, url] of [['入口master', entry], ['final(media)', final]]) {
    const r = spawnSync(FF, ['-hide_banner', '-i', url, '-t', '6', '-f', 'null', '-'], { encoding: 'utf8', timeout: 40000 });
    const s = String(r.stderr || '');
    console.log('\n=== ' + label + ' ===');
    console.log(s.split('\n').filter(l => /Stream #|Input #|Error|error|404|403/.test(l)).slice(0, 6).join('\n'));
  }
})();

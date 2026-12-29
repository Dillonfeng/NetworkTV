// NetworkTV 路 涓昏繘绋嬶紙Electron 鍏ュ彛锛涗篃鍙?`node main.js` 鍗曠嫭璺戜唬鐞嗭級
// 浠ｇ悊閫昏緫绉绘鑷?tools/proxy_server.py锛?
//  - 璺熼殢 3xx 璺宠浆
//  - 妫€娴?HLS 鎾斁鍒楄〃骞舵妸鍏朵腑鎵€鏈?URI 鏀瑰啓璧颁唬鐞嗭紙Hls.js 鍏ㄧ▼鍚屾簮锛?
//  - 鎵€鏈夊搷搴斿甫 Access-Control-Allow-Origin: *
const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');
const { URL } = require('url');
const crypto = require('crypto');
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (e) {}

const PORT = 8321;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': '*',
};

// ---- 本地 ffmpeg 转码兜底（HEVC -> H.264 本地 HLS，免费、不依赖系统 HEVC 扩展）----
const FFMPEG = path.join(__dirname, 'bin', 'ffmpeg.exe');
const TR_ROOT = path.join(os.tmpdir(), 'networktv-tr');
const trSessions = new Map();
let trCounter = 0;

function ffmpegPath() {
  const cands = [];
  if (process.resourcesPath) cands.push(path.join(process.resourcesPath, 'bin', 'ffmpeg.exe'));
  cands.push(FFMPEG);
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return 'ffmpeg';
}

function stopTrSession(id) {
  const s = trSessions.get(id);
  if (!s) return;
  s.stopped = true;
  trSessions.delete(id);
  if (s.pipeWatch) { clearTimeout(s.pipeWatch); s.pipeWatch = null; }
  try { if (s.proc && !s.proc.killed) s.proc.kill('SIGKILL'); } catch (e) {}
  try { if (s.dir) fs.rmSync(s.dir, { recursive: true, force: true }); } catch (e) {}
}

function stopTrByUrl(url) {
  for (const s of trSessions.values()) if (s.url === url) stopTrSession(s.id);
}

const HEVC_URLS = new Set(["http://8.137.121.66:20241/623899368","http://8.137.121.66:20241/947472496","http://183.239.248.218:8181/tsfile/live/1048_1.m3u8?key=txiptv&playlive=1&authid=0","http://applive.iebrmt.cn/live/ls1.m3u8?txSecret=c9d94de7720d19569051c533a7ec43a9&txTime=8375D652","http://8.137.121.66:20241/651632657","http://8.137.121.66:20241/624878405","http://8.137.121.66:20241/667987558","http://8.137.121.66:20241/624878440","http://8.137.121.66:20241/608807420","http://8.137.121.66:20241/631780532","http://8.137.121.66:20241/631780421","http://8.137.121.66:20241/641886683","http://8.137.121.66:20241/624878396","http://8.137.121.66:20241/624878356"]);
function ensureTrSession(url, smooth, force) {
  // 复用会话必须参数一致：smooth/force 决定 vArgs（是否降码率/强制重编码），
  // 旧会话按老参数在跑时复用会出现「降码率不生效」或 copy 输出无视频轨（有声音没画面）。
  // 这两个判定与下面 vArgs 分支用的是同一套规则，sd43 源本来就忽略 force。
  const effForce = !!force && !/183\.11\.239\.36:808\/hls\/65\//.test(url);
  const effSmooth = !!smooth || (/183\.239\.248\.218|218\.13\.138\.139/.test(url) && !/tsfile\/live\/(0011|0012|0015)_1/.test(url));
  for (const s of trSessions.values()) {
    if (s.url !== url || s.dead) continue;
    if (s.smooth !== effSmooth || s.force !== effForce) {
      log('[tr] 转码参数变化 → 重建会话 smooth=' + s.smooth + '->' + effSmooth + ' force=' + s.force + '->' + effForce + ' ' + url.slice(0, 70));
      stopTrSession(s.id);
      break;
    }
    s.lastUsed = Date.now(); return s;
  }
  const id = 'tr' + (++trCounter) + '_' + Date.now().toString(36);
  const hevcHost = /mgtv\.com|122\.55\.252\.134|111\.59\.24\.227|hebyun\.com\.cn|8\.137\.121\.66:20241/.test(url) || HEVC_URLS.has(url);
  // 配额受限的高码率源：单个分片只容忍 2-3 次请求，并发路数上不去（实测 N>=4 直接 404），
  // 靠并发无法把余量拉开，只能降码率换取播放余量。转码到 720p/1400k 后，
  // 源侧只需稳定给到 ~2Mbps 即可流畅（原本需要 3.5Mbps+）。
  const LOWBR_HOSTS = /74\.91\.26\.218|192\.187\.123\.50|107\.150\.50\.82|38\.75\.136\.137|63\.141\.230\.178/;
  const offCdn = /ldncctvwbcd|ldocctvwbcd/.test(url);
  const mpeg2Host = /110\.72\.84\.(44|64):808\/hls\/(3|6|8|12|16|17|18|20|24|25|26|29|31|33|34|35|41|42|44|45|46|47|48|49|50|53|55|56|57|58|59|97|98|99|100|101|102|105|106|113|114|115|116|117|118)\/|183\.239\.248\.218:8181\/tsfile\/live\/(0003|0005|0006|0008|0013|0014|0110|0121|0141)_1/.test(url);
  // 120.198.95.220 同时承载 4:3(16:15) 与 16:9(64:45) 的 MPEG-2 台，保留源 SAR，不做强制拉伸
  const mpeg2KeepSar = /120\.198\.95\.220:9901/.test(url); // 央视频官方 CDN：-c:v copy 转封装，不重编码
  // 新疆卫视 0110：MPEG-2 1080/576 源，经本机 proxy 时带 reconnect_at_eof 会在列表 EOF 处反复重连（一个分片都出不来），去掉该参数立刻正常
  // 183.239.248.218 tsfile 列表：带 reconnect_at_eof 时实测 30s 一片都出不来（反复重连 EOF），
  // 去掉后首片 10s 出。这里按 host 统一关掉，不再只对个别频道号生效。
  // 5 秒分片的 IPTV 节点：单连接只给到 ~4.5Mbps 而流本身就要 4.5Mbps，
  // 直连必抖。这里原分辨率重编码压到 2.4M（不动画幅），播端才有余量。
  // smooth=true：播放端判定「多连接预取喂不动」后显式要求降码率（同分辨率、不动画幅）
  const trSmoothHost = !!smooth || (/183\.239\.248\.218|218\.13\.138\.139/.test(url) && !/tsfile\/live\/(0011|0012|0015)_1/.test(url));
  const needLowBr = !hevcHost && LOWBR_HOSTS.test(url);
  // 源音频本身是 AAC-LC 48k 的台，直接透传，少一层重编码
  const aCopy = /videoplaynew\.yanqingrmzx\.com/.test(url);
  // MPEG-2 标清源：锁死原 SAR（16:15 = 4:3），不 scale、不拉伸，画幅一律不动。
  // zerolatency 强制关闭 B 帧和 lookahead，场景切换处码率分配跟不上 -> 局部块。
  // 改 film 调优 + 3 帧 B + lookahead，GOP 压到 12 帧，切换瞬间不再糊。
  const tr108 = /183\.237\.95\.108|183\.239\.248\.218:8181\/tsfile\/live\/(0011|0131)_1|120\.198\.84\.146/.test(url); // 0011(CCTV-11)/0131(山东卫视) 1080p50 软解只有 8-18fps，改走限帧 25 转码
  // 新疆卫视 65：720x576 SAR 16:15 的 4:3 标清，且是场编码（50 场/秒）。Chromium(hls.js/MSE) 不认 H.264 VUI 里的 SAR，
  // 直接播会把 720x576 当 5:4 -> 画面显得「细高」。这里 tinterlace 合场 + yadif 去隔行 + 把 SAR 烤进像素(768x576, SAR1:1)，
  // 输出 25p，既不变形也没有横条。
  const sd43 = /183\.11\.239\.36:808\/hls\/65\//.test(url);
  // 客户端判定「这路源根本解不出来」（MPEG-2/HEVC 等）时会带 x=1 要求强制重编码：
  // 通用档，不依赖任何频道名单。顺手把 SAR 烤进像素（Chromium 不认 SAR；源是 1:1 时 scale 等于不动画幅）。
  const forceRe = !!force && !sd43;
  const vArgs = sd43
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p',
       '-vf', 'tinterlace=merge,yadif=0:-1:0,scale=768:576,setsar=1',
       '-r', '25',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'main', '-level', '3.1',
       '-b:v', '2200k', '-maxrate', '2800k', '-bufsize', '3600k']
    : forceRe
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p',
       '-vf', 'yadif=0:-1:0,scale=trunc(iw*sar/2)*2:ih,setsar=1',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '50', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'main', '-level', '3.1',
       '-b:v', '2200k', '-maxrate', '2800k', '-bufsize', '3600k']
    : mpeg2KeepSar
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '12', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'main', '-level', '3.1',
       '-b:v', '2200k', '-maxrate', '3000k', '-bufsize', '3600k']
    : mpeg2Host
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=trunc(iw*sar/2)*2:ih,setsar=1',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '12', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'main', '-level', '3.1',
       '-b:v', '2600k', '-maxrate', '3400k', '-bufsize', '4000k']
    : offCdn
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'high', '-level', '3.1',
       '-b:v', '2000k', '-maxrate', '2600k', '-bufsize', '3600k']
    : tr108
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',
       '-pix_fmt', 'yuv420p', '-r', '25',
       '-bf', '2', '-rc-lookahead', '10',
       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',
       '-profile:v', 'high', '-level', '4.2',
       '-b:v', '2800k', '-maxrate', '3400k', '-bufsize', '4200k']
    : hevcHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k']
    : trSmoothHost
    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       // 降码率档必须连分辨率一起降到 720p：源本身喂不动时（1080p 多连仍只有 10 来帧），
       // 只压码率不降分辨率，解码端依旧扛不住。setsar=1 把 SAR 烤进像素，避免变形。
       '-vf', 'scale=-2:720:force_original_aspect_ratio=decrease,setsar=1',
       '-g', '50', '-profile:v', 'high', '-level', '4.0',
       '-b:v', '1500k', '-maxrate', '1800k', '-bufsize', '3000k']
    : needLowBr
      ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
         '-pix_fmt', 'yuv420p',
         '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',
         '-g', '40', '-profile:v', 'main', '-b:v', '1400k', '-maxrate', '1600k', '-bufsize', '2800k']
      : ['-c:v', 'copy'];
  // 108 节点走本机 proxy 会把 m3u8 弄坏（##EXT-X-VERSION / End of file 循环），ffmpeg 直连反而稳
  // 转码源默认全部走本机代理：分片由代理做 Range 多路并发，ffmpeg 单连被限速的源也能喂满。
  // 例外：0011/0131 走代理会把 m3u8 拖坏（ffmpeg 直连实测 30s 出片）。
  // 218.13.138.139 对并发 Range 限速（单连 29Mbps、8 路并发只剩 3.7Mbps），经代理反而喂不动，必须直连。
  // 218.13.138.139 也从「直连」改成走代理：单连喂不满的源必须靠多连（downloadSeg 按 Range 自动多路），
  // 直连等于永久放弃多连。若代理侧异常，pipeWatch 12s 会自动回退直连。
  const viaProxy = !/tsfile\/live\/(0011|0131)_1/.test(url);
  const proxyUrl = 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(url) + '&lf=1';
  const s = { id, url, proc: null, dir: null, playlist: null, lastUsed: Date.now(), dead: false, stopped: false, retries: 0, smooth: effSmooth, force: effForce };

  function spawnProc() {
    if (s.dir) { try { fs.rmSync(s.dir, { recursive: true, force: true }); } catch (e) {} }
    const dir = path.join(TR_ROOT, id + (s.retries > 0 ? '_r' + s.retries : ''));
    fs.mkdirSync(dir, { recursive: true });
    const seg = path.join(dir, 'seg%03d.ts');
    const playlist = path.join(dir, 'index.m3u8');
    // 代理只是加速手段：有些源对并发 Range 限速、或经代理后列表是坏的，
    // 这种源由下面的 20s 看门狗自动改直连，不按频道写死。
    const useProxy = viaProxy && !s.directFallback;
    const inputUrl = useProxy ? proxyUrl : url;
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-user_agent', UA,
      // 只保留断连重连，绝不用 -reconnect_at_eof：/tr 的输入永远是 m3u8，带上它 ffmpeg 会把
      // 列表当成"可续读的字节流"，读到列表末尾就按偏移重连（日志 Will reconnect at 359 →
      // End of file 循环），一个分片都打不开。列表刷新本来就由 HLS 解复用器重新拉取。
      '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5',
      // MPEG-2 源探测窗口不能开太大：2M 的 analyze/probe 在这种 5s 分片源上实测要 40s 才出第一片，
      // 播放端等不到画面就判黑屏换源。压到 500k/400k 起播只要几秒，MPEG-2 也够判流。
      // 裸切 tsfile 源的分片可能从 GOP 中间起片（片头没有 SPS/PPS），探测窗口太小会让
      // ffmpeg 认不出 H.264（probed stream 0 failed → 一片都出不来）。正常源首个 SPS 就在
      // 包头上，探测很早就结束，放大上限只影响这类缺陷源。
      '-analyzeduration', mpeg2Host ? '500k' : ((hevcHost || offCdn || mpeg2KeepSar || trSmoothHost || tr108 || /1\.94\.31\.214/.test(url)) ? '2M' : (needLowBr ? '700k' : '2M')),
      '-probesize', mpeg2Host ? '400k' : ((hevcHost || offCdn || mpeg2KeepSar || trSmoothHost || tr108 || /1\.94\.31\.214/.test(url)) ? '2M' : (needLowBr ? '700k' : '2M')),
      '-rw_timeout', '15000000',
      '-fflags', '+genpts',
      // 经本机代理时列表只保留最新几片；8445 源分片 5s/GOP 长，都从最后一片起播才能快速出片
      ...((useProxy || /221\.7\.175\.154:8445/.test(url)) ? ['-live_start_index', '-1'] : []),
      '-i', inputUrl,
      '-map', '0:v?', '-map', '0:a?',
      ...vArgs,
      ...(aCopy ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-af', 'aresample=async=1:first_pts=0']),
      '-f', 'hls', '-hls_time', '2', '-hls_init_time', '0.5', '-hls_list_size', '20',
      '-hls_flags', 'delete_segments+append_list+omit_endlist',
      '-hls_segment_filename', seg, playlist,
    ];
    const proc = spawn(ffmpegPath(), args, { windowsHide: true });
    s.proc = proc; s.dir = dir; s.playlist = playlist; s.dead = false;
    // 走代理 12s 还一个分片都没产出 → 判代理喂不动/列表被改坏，杀进程让 scheduleRestart 用直连重来一次
    if (s.pipeWatch) { clearTimeout(s.pipeWatch); s.pipeWatch = null; }
    if (useProxy) {
      s.pipeWatch = setTimeout(() => {
        s.pipeWatch = null;
        if (s.stopped || trSessions.get(id) !== s || s.directFallback) return;
        let n = 0; try { n = fs.readdirSync(dir).filter(f => f.endsWith('.ts')).length; } catch (e) {}
        if (n > 0) return;
        s.directFallback = true;
        log('[tr] 经代理 12s 无分片 → 改直连重试 ' + url.slice(0, 70));
        try { if (s.proc && !s.proc.killed) s.proc.kill('SIGKILL'); } catch (e) {}
      }, 12000);
    }
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d; if (stderr.length > 4000) stderr = stderr.slice(-4000); });
    proc.on('error', (e) => { log('[tr] ffmpeg spawn error: ' + e.message + ' ' + url.slice(0, 60)); scheduleRestart(); });
    proc.on('exit', (code, signal) => {
      s.dead = true;
      if (code && code !== 0) log('[tr] ffmpeg exit=' + code + ' sig=' + (signal || 'none') + ' retry=' + s.retries + ' ' + url.slice(0, 60) + ' :: ' + stderr.slice(-300).replace(/\s+/g, ' '));
      else log('[tr] ffmpeg eof code=' + code + ' sig=' + (signal || 'none') + ' retry=' + s.retries + ' ' + url.slice(0, 60));
      scheduleRestart();
    });
  }

  function scheduleRestart() {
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
  }

  spawnProc();
  trSessions.set(id, s);
  return s;
}

setInterval(() => {
  const now = Date.now();
  for (const s of trSessions.values()) {
    if (now - s.lastUsed > 120000) stopTrSession(s.id);
  }
}, 60000).unref();

function serveTr(req, res) {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/tr/stop') {
    const target = u.searchParams.get('u');
    if (target) stopTrByUrl(target);
    res.writeHead(204, CORS); res.end(); return;
  }
  if (u.pathname === '/tr') {
    const target = u.searchParams.get('u');
    if (!target || !/^https?:\/\//.test(target)) { res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('bad url'); return; }
    let s;
    const smooth = u.searchParams.get('smooth') === '1';
    const force = u.searchParams.get('x') === '1';
    try { s = ensureTrSession(target, smooth, force); } catch (e) { res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('tr init fail'); return; }
    res.writeHead(302, Object.assign({}, CORS, { location: '/tr/' + s.id + '/index.m3u8' })); res.end(); return;
  }
  const m = u.pathname.match(/^\/tr\/([^/]+)\/([^/]+)$/);
  if (m) {
    const s = trSessions.get(m[1]);
    if (!s) { res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('no session'); return; }
    s.lastUsed = Date.now();
    const file = m[2];
    if (/[\\/]/.test(file)) { res.writeHead(400, Object.assign({}, CORS)); res.end('bad'); return; }
    const fp = path.join(s.dir, file);
    // 播放列表还没生成时返回"空直播列表"而不是 404：
    // 404 会被 hls.js 判成致命 manifest 错误，5 次重试后整个转码会话被重启，永远起不来
    if (!fs.existsSync(fp) && file.endsWith('.m3u8')) {
      res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-cache' }));
      res.end('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:EVENT\n');
      return;
    }
    if (!fp.startsWith(s.dir) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404, Object.assign({}, CORS)); res.end('missing'); return; }
    const type = file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t';
    res.writeHead(200, Object.assign({}, CORS, { 'content-type': type }));
    fs.createReadStream(fp).pipe(res);
    return;
  }
  res.writeHead(404, Object.assign({}, CORS)); res.end('not found');
}


// 上游长连接复用：每个分片/播放列表不再重复握手，显著降低延迟、播放更流畅
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 128 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 128 });

// 璺熼殢 3xx 璺宠浆锛宺esolve {res, url}锛坲rl 涓烘渶缁堝湴鍧€锛屼緵鎾斁鍒楄〃鏀瑰啓锛?
function getWithRedirects(urlStr, timeoutMs, maxRedirects = 5, extraHeaders = null, hardMs = 0) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === 'https:' ? https : http;
    const agent = u.protocol === 'https:' ? httpsAgent : httpAgent;
    const baseHeaders = Object.assign({ 'user-agent': UA, 'accept': '*/*' },
      /qtv\.com\.cn/i.test(u.hostname) ? { referer: 'https://www.qtv.com.cn/' } :
      // 益阳广电的官方直播 m3u8 校验 Referer，裸请求 403
      (/sms\.yyrtv\.com/i.test(u.hostname) ? { referer: 'https://www.yyrtv.com/' } :
      // 河南台 hndt/tvcdn/hntv 系列 CDN 校验来源站点
      (/(^|\.)(hndt\.com|hntv\.tv)$/i.test(u.hostname) ? { referer: 'https://static.hntv.tv/' } : {})));
    const headers = extraHeaders ? Object.assign(baseHeaders, extraHeaders) : baseHeaders;
    const req = mod.get(u, Object.assign({
      timeout: timeoutMs, agent: agent, headers: headers, insecureHTTPParser: true,
      // 泰安广电 tazszb.1545ts.net:19443 是自签证书，Chromium 会直接拒绝；
      // 对这类 host 跳过证书校验，由本地代理统一转成 http 交给播放器。
    }, /tazszb\.1545ts\.net/i.test(u.hostname) ? { rejectUnauthorized: false } : {}), (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && maxRedirects > 0) {
        res.resume();
        getWithRedirects(new URL(res.headers.location, u).toString(), timeoutMs, maxRedirects - 1, extraHeaders, hardMs).then(resolve, reject);
      } else {
        resolve({ res, url: u.toString() });
      }
    });
    req.on('timeout', () => req.destroy(new Error('upstream timeout')));
    req.on('error', reject);
    // 墙钟硬截止：覆盖 TTFB + 响应体全程。socket 空闲超时抓不住“一直在慢滴”的连接，
    // 实测有分片拖 35s。到点直接销毁 socket，由上层重试。
    if (hardMs > 0) {
      const t = setTimeout(() => req.destroy(new Error('hard deadline ' + hardMs + 'ms')), hardMs);
      req.on('close', () => clearTimeout(t));
    }
  });
}

const URI_RE = /URI="([^"]+)"/g;
function isHls(data) {
  const head = data.slice(0, 2048).toString('utf-8').replace(/^\uFEFF/, '');
  return head.trimStart().startsWith('#EXTM3U') || head.includes('#EXTINF') || head.includes('#EXT-X-');
}
function proxyPath(u, lf) { return '/proxy?u=' + encodeURIComponent(u) + (lf ? '&lf=1' : ''); }
// 商丘网络电视台新闻综合：入口是 php，302 后才是 m3u8（每次续签），需按播放列表处理
function isSqLive(u){ return /get_sqtv_live\.php/i.test(String(u||'')); }

// 源站同一频道会被负载均衡到多套后端，各自分片编号/时间轴独立。
// 列表刷新时若"血统"（host+目录+文件名前缀）变化，必须插入 DISCONTINUITY。
const PL_LINEAGE = new Map();
function lineageOf(u) {
  try {
    const x = new URL(u);
    const m = x.pathname.match(/^(.*\/)([^0-9/]*)\d+\.ts$/i);
    return x.host + (m ? m[1] + m[2] : x.pathname.replace(/\d+/g, '#'));
  } catch (e) { return String(u); }
}
// ffmpeg 输入用：只保留最后 n 个分片，避免从已过期的旧分片起播（源分片 5s 滚动）
function trimLatestSegments(text, n) {
  const lines = text.split(/\r?\n/);
  const head = [];
  const groups = [];
  let cur = [];
  let mediaSeq = 0;
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) continue;
    if (/^#EXT-X-MEDIA-SEQUENCE:/.test(t)) { mediaSeq = parseInt(t.split(':')[1], 10) || 0; continue; }
    if (!cur.length && !groups.length && !/^#EXTINF/.test(t) && t.charAt(0) === '#') { head.push(t); continue; }
    cur.push(t);
    if (t.charAt(0) !== '#') { groups.push(cur); cur = []; }
  }
  if (cur.length) groups.push(cur);
  if (!groups.length) return text;
  const keep = groups.slice(-n);
  const offset = groups.length - keep.length;
  const out = ['#EXTM3U'];
  for (const h of head) if (!/^#EXTM3U$/.test(h) && !/^##?EXT-X-VERSION/.test(h) && !/^#EXT-X-MEDIA-SEQUENCE/.test(h)) out.push(h);
  out.push('#EXT-X-VERSION:3');
  // MEDIA-SEQUENCE 必须等于「第一个分片的序号」。不少 tsfile 源把它写成最后一片的序号
  // （比首片大 2），hls.js 按 URL 走不敏感，但 ffmpeg 用序号判过期，会把整窗分片都当过期，
  // 结果 /tr 一个分片都出不来（日志表现为 Will reconnect ... End of file 循环）。
  let firstSeq = null;
  for (const g of keep) {
    for (const l of g) {
      if (l.charAt(0) === '#') continue;
      const m = l.match(/(\d+)\.ts(\?|$)/);
      if (m) firstSeq = parseInt(m[1], 10);
      break;
    }
    if (firstSeq != null) break;
  }
  out.push('#EXT-X-MEDIA-SEQUENCE:' + (firstSeq != null ? firstSeq : (mediaSeq + offset)));
  for (const g of keep) for (const l of g) out.push(l);
  return out.join('\n') + '\n';
}
function rewritePlaylist(text, baseUrl, lineageKey, cut, lf, hasCut) {
  // 轮播（带 cut）必须把 cut 传给子列表/子资源：master→variant 层层透传，
  // 否则只有 master 有 VOD 标记，variant 仍是裸直播列表，播放器照样回跳。
  const pp = (u2) => { const s = proxyPath(u2, lf); return hasCut ? s + '&cut=' + cut : s; };
  // VOLC_MASTER_ONE 央视官方 CDN 的 master 只保留最高档一路，并补 CODECS（否则 hls.js 探测 SPS 失败）
  if (/volcfcdn\.com/.test(baseUrl) && /#EXT-X-STREAM-INF/.test(text)) {
    var vl = text.split(/\r?\n/), vinf = null, vuri = null;
    for (var vi = 0; vi < vl.length; vi++) {
      var vt = vl[vi].trim(); if (!vt) continue;
      if (vt.indexOf('#EXT-X-STREAM-INF') === 0) { vinf = vt; continue; }
      if (vinf && vt.charAt(0) !== '#') { vuri = vt; break; }
    }
    if (vinf && vuri) {
      var vabs = new URL(vuri, baseUrl).toString();
      if (!/CODECS=/.test(vinf)) vinf += ',CODECS="avc1.64001f,mp4a.40.2"';
      return ['#EXTM3U', '#EXT-X-VERSION:3', vinf, pp(vabs)].join('\r\n');
    }
  }
  const lines = text.split(/\r?\n/);
  // 预扫描首个分片，判断这次刷新是否换了后端（血统）
  let firstSeg = null;
  for (const l of lines) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    try { firstSeg = new URL(t, baseUrl).toString(); } catch (e) {}
    break;
  }
  let needDisc = false;
  if (firstSeg && lineageKey) {
    const lk = lineageOf(firstSeg);
    const prev = PL_LINEAGE.get(lineageKey);
    if (prev && prev !== lk) { needDisc = true; console.log('[disc] 后端切换 ' + prev + ' -> ' + lk); }
    PL_LINEAGE.set(lineageKey, lk);
    if (PL_LINEAGE.size > 200) PL_LINEAGE.delete(PL_LINEAGE.keys().next().value);
  }
  const out = [];
  let discDone = false;
  for (const line of lines) {
    const t = line.trim();
    if (!t) { out.push(line); continue; }
    if (t.startsWith('#EXT-X-STREAM-INF:') && !/CODECS=/.test(t) && /volcfcdn\.com/.test(baseUrl)) {
      out.push(t + ',CODECS="avc1.64001f,mp4a.40.2"');
      continue;
    }
    if (t.startsWith('#')) {
      if (needDisc && !discDone && t.startsWith('#EXTINF')) { out.push('#EXT-X-DISCONTINUITY'); discDone = true; }
      out.push(line.replace(URI_RE, (m, uri) => 'URI="' + pp(new URL(uri, baseUrl).toString()) + '"'));
      continue;
    }
    let abs = t;
    try { abs = new URL(t, baseUrl).toString(); } catch (e) {}
    if (DISC_BEFORE.has(abs)) out.push('#EXT-X-DISCONTINUITY');
    out.push(pp(abs));
  }
  // 轮播台：列表是整集且无 ENDLIST，播放器会当直播反复刷新、并在缓冲耗尽后
  // 把播放头拉回“直播边缘-3片”（实测回跳约 75 秒重播已看内容）。
  // 只要带 cut 参数（即来自 /car）就强制补 VOD 标记和 ENDLIST，按 offsetTs 丢掉已播分片，
  // 播完触发 ended 进下一集。cut=0（刚换集）也要标记，否则直播语义卷土重来。
  if (hasCut) {
    const head = [], segs = [];
    let i = 0;
    for (; i < out.length; i++) {
      const t = out[i].trim();
      if (t.startsWith('#EXTINF')) break;
      if (t.startsWith('#EXT-X-MEDIA-SEQUENCE')) continue;
      if (t === '#EXT-X-ENDLIST') continue;
      head.push(out[i]);
    }
    while (i < out.length) {
      const t = out[i].trim();
      if (t.startsWith('#EXTINF')) {
        const d = parseFloat(t.split(':')[1].split(',')[0]) || 0;
        const uri = (out[i + 1] || '').trim();
        if (uri && uri.charAt(0) !== '#') segs.push({ inf: out[i], uri, d });
        i += 2;
        continue;
      }
      i++;
    }
    let acc = 0, k = 0;
    while (k < segs.length && acc + segs[k].d <= cut) { acc += segs[k].d; k++; }
    if (k >= segs.length) k = Math.max(0, segs.length - 1);
    const fixed = head.concat(['#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD']);
    for (let j = k; j < segs.length; j++) { fixed.push(segs[j].inf); fixed.push(segs[j].uri); }
    fixed.push('#EXT-X-ENDLIST');
    return fixed.join('\r\n');
  }
  return out.join('\r\n');
}

// 从 TS 里取首个视频 PTS（秒），用于判定相邻分片时间轴是否连续
function firstVideoPts(buf) {
  if (!buf || buf[0] !== 0x47) return null;
  let pmt = -1, vid = -1;
  for (let o = 0; o + 188 <= buf.length; o += 188) {
    if (buf[o] !== 0x47) continue;
    if (!(buf[o + 1] & 0x40)) continue;
    const pid = ((buf[o + 1] & 0x1f) << 8) | buf[o + 2];
    const afc = (buf[o + 3] >> 4) & 3;
    let q0 = o + 4;
    if (afc & 2) q0 += 1 + buf[q0];
    if (!(afc & 1)) continue;
    if (pid === 0) {
      const s2 = q0 + 1 + buf[q0];
      if (buf[s2] === 0) {
        const len = ((buf[s2 + 1] & 0x0f) << 8) | buf[s2 + 2];
        for (let q = s2 + 8; q + 4 <= s2 + 3 + len - 4; q += 4) {
          if ((buf[q] << 8) | buf[q + 1]) { pmt = ((buf[q + 2] & 0x1f) << 8) | buf[q + 3]; break; }
        }
      }
    } else if (pid === pmt && buf[q0] === 2) {
      const len = ((buf[q0 + 1] & 0x0f) << 8) | buf[q0 + 2];
      let q = q0 + 12;
      while (q + 5 <= q0 + 3 + len - 4) {
        const ty = buf[q], ep = ((buf[q + 1] & 0x1f) << 8) | buf[q + 2];
        const esl = ((buf[q + 3] & 0x0f) << 8) | buf[q + 4];
        if (ty === 0x1b || ty === 0x24 || ty === 2) { vid = ep; break; }
        q += 5 + esl;
      }
    } else if (pid === vid && buf[q0] === 0 && buf[q0 + 1] === 0 && buf[q0 + 2] === 1 && (buf[q0 + 7] & 0x80)) {
      const b = buf;
      const pts = ((b[q0 + 9] >> 1) & 7) * 1073741824 + ((b[q0 + 10] * 128 + (b[q0 + 11] >> 1)) * 32768) + (b[q0 + 12] * 128 + (b[q0 + 13] >> 1));
      return pts / 90000;
    }
  }
  return null;
}
const SEG_PTS = new Map();     // url -> 首帧 PTS
const DISC_BEFORE = new Set(); // 需要在其前插入 EXT-X-DISCONTINUITY 的分片
function noteSegPts(u, buf) {
  let pts;
  try { pts = firstVideoPts(buf); } catch (e) { return; }
  if (pts == null) return;
  SEG_PTS.set(u, pts);
  if (SEG_PTS.size > 400) SEG_PTS.delete(SEG_PTS.keys().next().value);
  const i = PF.segs.findIndex((x) => x.u === u);
  if (i <= 0) return;
  const prev = PF.segs[i - 1];
  const pp = SEG_PTS.get(prev.u);
  if (pp == null) return;
  const d = pts - pp;
  if (d <= 0 || d > prev.dur * 2.5) {
    if (!DISC_BEFORE.has(u)) {
      DISC_BEFORE.add(u);
      if (DISC_BEFORE.size > 300) DISC_BEFORE.clear();
      console.log('[disc] PTS 跳变 ' + d.toFixed(1) + 's (期望 ' + prev.dur + 's) ' + u.slice(-28));
    }
  }
}


// ---- 分片预取缓存：聚合池单连接吞吐贴着码率跑(源3.2Mbps/单连接3.5-4.7Mbps)，抖动即卡。
// 实测同片 4 路并发聚合 20.9Mbps，故在代理侧并发预热后续分片；hls.js 到时直接命中本地缓存。
const SEG_CACHE = new Map();     // upstreamUrl -> {buf, t}
const SEG_INFLIGHT = new Map();  // upstreamUrl -> Promise<Buffer>
const SEG_CACHE_MAX = 26;
// 并发槽位：播放请求与 prefetch 分开计数，避免 prefetch 把播放请求饿死
const SEG_MAX_ACTIVE = 12;   // 普通分片（含播放）总并发上限
const SEG_MAX_PREFETCH = 6;  // prefetch 单独上限，超过就让路给播放
let segActive = 0;
let segPrefetchActive = 0;
let segPlayWait = 0;         // 正在等槽位的播放请求数

function segCacheGet(u) {
  const e = SEG_CACHE.get(u);
  if (!e) return null;
  SEG_CACHE.delete(u);
  return e.buf;
}
function segCachePeek(u) {
  const e = SEG_CACHE.get(u);
  return e ? e.buf : null;
}
// 广东新闻类源：分片片头缺 SPS/PPS，hls.js 直连只能出声音。
// 用 ffmpeg -c copy 纯重封装（不重编码），把 SPS/PPS 提到片头，播端即可直连、走并发预取。
const FIX_SPS_RE = /183\.237\.95\.108:9901\/tsfile\/live\/live_1031_1_|120\.198\.84\.146:9901\/tsfile\/live\/live_1013_1_/;
// 青海卫视：1920x1080 被源站错标成 SAR 3:4 / DAR 4:3，只改 SPS 画幅标记为方形像素。
// 同类错标（抽帧确认画面本身是 16:9 或 4:3 居中，仅标记写错）一并修正：
//   缙云综合/缙云新闻综合、荥阳综合、龙华有线、上街电视台
const FIX_DAR_RE = new RegExp(
  '112\\.27\\.5\\.218:9901/tsfile/live/faacts/0140_1[^/]*\\.ts(?:\\?|$)' +
  '|l\\.cztvcloud\\.com/channels/lantian/SXjinyun1/[^?]*\\.ts' +
  '|tvpull\\.dxhmt\\.cn:9081/tv/(10182|10902|10106)-1-\\d+\\.ts'
);
let fixSeq = 0;
function tsHasSpsPps(buf) {
  const n = Math.min(buf.length, 131072);
  let sps = false, pps = false;
  for (let i = 0; i + 4 < n; i++) {
    if (buf[i] !== 0 || buf[i + 1] !== 0 || buf[i + 2] !== 1) continue;
    const t = buf[i + 3] & 0x1f;
    if (t === 7) sps = true;
    else if (t === 8) pps = true;
    if (sps && pps) return true;
  }
  return false;
}
function remuxTsCopy(buf, fixAspect) {
  return new Promise((resolve, reject) => {
    const dir = path.join(os.tmpdir(), 'networktv-fix', String(process.pid) + '-' + (++fixSeq));
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const inp = path.join(dir, 'in.ts'), out = path.join(dir, 'out.ts');
    try { fs.writeFileSync(inp, buf); } catch (e) { return reject(e); }
    let proc;
    try {
      const args = ['-hide_banner', '-loglevel', 'error', '-y', '-copyts', '-i', inp, '-c', 'copy'];
      if (fixAspect) args.push('-bsf:v', 'h264_metadata=sample_aspect_ratio=1/1');
      args.push('-f', 'mpegts', out);
      proc = spawn(ffmpegPath(), args, { windowsHide: true });
    } catch (e) { return reject(e); }
    let err = '';
    proc.stderr.on('data', (d) => { if (err.length < 2048) err += d; });
    const to = setTimeout(() => { try { proc.kill('SIGKILL'); } catch (e) {} reject(new Error('remux timeout')); }, 12000);
    proc.on('error', (e) => { clearTimeout(to); reject(e); });
    proc.on('close', (code) => {
      clearTimeout(to);
      try {
        if (code === 0 && fs.existsSync(out)) resolve(fs.readFileSync(out));
        else reject(new Error('ffmpeg ' + code + ' ' + err.slice(-160)));
      } catch (e) { reject(e); }
      finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    });
  });
}
const SEG_PAR_MIN = 256 * 1024;   // 小于 256KB 的分片不走双连接

async function readAll(res) {
  const parts = [];
  for await (const c of res) parts.push(c);
  return Buffer.concat(parts);
}
// 慢滴分片保护：源站偶发“连接不断、每隔几秒才吐一点”，单靠 socket 空闲超时（12s）抓不住，
// 一片能拖 16~18s 把播放缓冲抽干。这里给整个响应体设墙钟上限，超时即销毁并触发重试。
function readAllDeadline(res, ms) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let done = false;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(t); fn(v); };
    const t = setTimeout(() => { res.destroy(); finish(reject, new Error('seg deadline ' + ms + 'ms')); }, ms);
    res.on('data', (c) => parts.push(c));
    res.on('end', () => finish(resolve, Buffer.concat(parts)));
    res.on('error', (e) => finish(reject, e));
    res.on('aborted', () => finish(reject, new Error('aborted')));
  });
}

// ---- 分片套娃兜底 ----
// 部分源把"分片"地址实际返回成 m3u8（甚至多层），hls.js 当 TS 追加会 bufferAppendError 卡死。
// 部分源的"分片"地址会返回 m3u8/HTML，而不是媒体字节。原样透传给 hls.js 会导致
// bufferAppendError 并长时间冻结，所以这里直接判定为失败（502），让播放器立刻换源/转码。
function isPlaylistBytes(buf) {
  if (!buf || !buf.length) return false;
  const s = buf.slice(0, 4096).toString('utf-8').replace(/^\uFEFF/, '').trimStart();
  return s.startsWith('#EXTM3U');
}
function looksLikeErrorBytes(buf) {
  if (!buf || !buf.length) return true;
  const s = buf.slice(0, 256).toString('utf-8').trimStart().toLowerCase();
  return s.startsWith('<html') || s.startsWith('<!doctype') || s.startsWith('{"');
}
// 记录"分片返回播放列表"的源：连续命中 3 次后 30s 内不再重试，直接快速失败，避免每片耗 3 次配额
const SEG_NESTED_HOST = new Map();
function noteNestedHost(host) {
  if (!host) return;
  const st = SEG_NESTED_HOST.get(host) || { n: 0, until: 0 };
  st.n++;
  if (st.n >= 3) {
    st.until = Date.now() + 30000; st.n = 0;
    console.log('[seg] ' + host + ' 分片实为播放列表，30s 内快速失败');
  }
  SEG_NESTED_HOST.set(host, st);
}
function nestedHostQuickFail(host) {
  const st = host && SEG_NESTED_HOST.get(host);
  return !!(st && st.until > Date.now());
}

// isPrefetch=true: 后台预取，受 SEG_MAX_PREFETCH 限制，有播放请求在等时主动让路
async function segFetch(u, isPrefetch, maxLanes) {
  const hit = segCacheGet(u);
  if (hit) { log('[seg] HIT  ' + u.slice(-50)); if (!isPrefetch) PF.playServed = true; return Promise.resolve(hit); }
  const inf = SEG_INFLIGHT.get(u);
  if (inf) return inf;
  const p = (async () => {
    if (isPrefetch) {
      // 预取：有播放请求在等就让路；预取自身并发不超过 SEG_MAX_PREFETCH
      while (segPlayWait > 0 || segPrefetchActive >= SEG_MAX_PREFETCH || segActive >= SEG_MAX_ACTIVE) {
        await new Promise(r => setTimeout(r, 80));
      }
      segPrefetchActive++;
    } else {
      // 播放请求：最高优先，只受总并发上限约束
      segPlayWait++;
      try {
        while (segActive >= SEG_MAX_ACTIVE) await new Promise(r => setTimeout(r, 60));
      } finally { segPlayWait--; }
    }
    segActive++;
    const t0 = Date.now();
    try {
      let host = '';
      try { host = new URL(u).hostname; } catch (e) {}
      const maxAttempts = nestedHostQuickFail(host) ? 1 : 2;
      let buf = null, lastErr = null;
      for (let attempt = 0; attempt < maxAttempts && !buf; attempt++) {
        try {
          const b = await downloadSeg(u, maxLanes);
          if (!isPlaylistBytes(b) && !looksLikeErrorBytes(b)) { buf = b; break; }
          if (isPlaylistBytes(b)) noteNestedHost(host);
          lastErr = new Error('not media (' + b.length + 'B)');
        } catch (e) { lastErr = e; }
        if (attempt + 1 < maxAttempts) await new Promise(r => setTimeout(r, 120));
      }
      if (!buf) throw lastErr || new Error('not media');
      noteSegPts(u, buf);
      // 片头缺 SPS/PPS 的源：副本重封装补回，交给 hls.js 直连
      if (FIX_SPS_RE.test(u) && !tsHasSpsPps(buf)) {
        try { const fb = await remuxTsCopy(buf); if (fb && fb.length > 4096) buf = fb; }
        catch (e) { log('[fix] FAIL ' + e.message); }
      } else if (FIX_DAR_RE.test(u)) {
        try { const fb = await remuxTsCopy(buf, true); if (fb && fb.length > 4096) buf = fb; }
        catch (e) { log('[dar] FAIL ' + e.message); }
      }
      if (!isPrefetch) PF.playServed = true;
      const took = Date.now() - t0;
      log('[seg] MISS ' + took + 'ms ' + (buf.length?Math.round(buf.length/1024)+'KB':'?') + ' ' + u.slice(-50));
      const now = Date.now();
      SEG_CACHE.set(u, { buf, t: now });
      for (const [k, v] of SEG_CACHE) { if (now - v.t > 180000) SEG_CACHE.delete(k); }
      if (SEG_CACHE.size > SEG_CACHE_MAX) SEG_CACHE.delete(SEG_CACHE.keys().next().value);
      return buf;
    } catch (e) {
      log('[seg] FAIL ' + (Date.now()-t0) + 'ms ' + e.message + ' ' + u.slice(-50));
      throw e;
    } finally { segActive--; if (isPrefetch) segPrefetchActive--; SEG_INFLIGHT.delete(u); }
  })();
  SEG_INFLIGHT.set(u, p);
  return p.catch((e) => { throw e; });
}

async function fetchChunk(u, a, b, tries = 2) {
  let lastErr = null;
  for (let t = 0; t < tries; t++) {
    try {
      const r = await getWithRedirects(u, 20000, 5, { range: 'bytes=' + a + '-' + b });
      const rs = r.res;
      if (rs.statusCode === 200) {
        // 服务端忽略 Range，返回整包 → 自己切片
        const all = await readAll(rs);
        if (all.length >= b + 1) return all.slice(a, b + 1);
        return all.slice(a);
      }
      if (rs.statusCode === 206) return readAll(rs);
      rs.resume();
      lastErr = new Error('HTTP ' + rs.statusCode);
    } catch (e) { lastErr = e; }
    await new Promise(r => setTimeout(r, 200));
  }
  throw lastErr || new Error('chunk failed');
}

async function plainGet(u, attempts = 2, fresh = false) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      // fresh=true 时强制新建 TCP 连接：这些免费源常把同一 URL 的 404/200 分布在不同边缘，
      // 复用 keep-alive 会一直打到坏边缘，换连接才能拿到正常分片。
      const r = await getWithRedirects(u, 25000, 5, fresh ? { connection: 'close' } : null);
      if (r.res.statusCode === 200) return readAll(r.res);
      r.res.resume();
      lastErr = new Error('HTTP ' + r.res.statusCode);
    } catch (e) { lastErr = e; }
    await new Promise(r => setTimeout(r, fresh ? 400 : 250));
  }
  throw lastErr || new Error('plain get failed');
}

// ---- 上游 host 连接预算（稳定优先）----
// 旧做法按"分片任务 × 分片内分路"放大并发，同一 IP 最高能被打到 60 路，
// 免费源配额一超就是 404/断连，反过来制造卡顿。现在统一成：每个 host 一个全局令牌桶，
// 分片内分路也必须从这个桶里扣，默认 2 条，连续成功才缓慢放一档，失败立刻收紧并冷却。
const HOST_B = new Map();
const HOST_LIMIT_MAX = 8;
const HOST_COOL_MS = 4000;
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
function hostOfU(u) { try { return new URL(u).hostname; } catch (e) { return '?'; } }
const BIG_HOSTS = /183\.239\.248\.218|218\.13\.138\.139|222\.169\.85\.8|110\.72\.84\.|183\.237\.95\.108/;
// 多连不再按 host 白名单：每个 host 首次拉分片时探测 Range，支持就默认多路，不支持自动退回单连。
const MULTI_LANES = 50;
// 实测拒绝并发/206 的源：222.169.85.8 三路并发 26s 拿到 0 字节，Range 1MB 要 8.9s（整包 5MB 反而更快）
const NO_PAR_HOSTS = /222\.169\.85\.8/;
function hostB(host) {
  let b = HOST_B.get(host);
  if (!b) {
    b = { limit: 60, active: 0, q: [], ok: 0, fail: 0, coolUntil: 0, par: 1, parHoldUntil: 0, multi: undefined, multiRetryAt: 0 };
    HOST_B.set(host, b);
  }
  return b;
}
function hostPump(b) {
  while (b.q.length && b.active < b.limit && Date.now() > b.coolUntil) b.q.shift()();
}
function hostAcquire(host, urgent, burst) {
  const b = hostB(host);
  const cap = burst ? b.limit + 1 : b.limit;
  if (b.active < cap && (urgent || Date.now() > b.coolUntil)) {
    b.active++;
    let done = false;
    return Promise.resolve(() => { if (done) return; done = true; b.active--; hostPump(b); });
  }
  return new Promise((resolve) => {
    b.q.push(() => {
      b.active++;
      let done = false;
      resolve(() => { if (done) return; done = true; b.active--; hostPump(b); });
    });
  });
}
function hostOk(host) {
  const b = hostB(host);
  b.ok++; b.fail = 0;
  if (b.ok >= 4 && b.limit < HOST_LIMIT_MAX) { b.limit++; b.ok = 0; console.log('[host] ' + host + ' 放量到 ' + b.limit); }
}
function hostFail(host) {
  const b = hostB(host);
  b.fail++; b.ok = 0;
  if (b.fail >= 2) {
    b.limit = Math.max(BIG_HOSTS.test(host) ? 2 : 1, b.limit - 1); b.fail = 0; b.coolUntil = Date.now() + HOST_COOL_MS;
    console.warn('[host] ' + host + ' 收紧到 ' + b.limit + '，冷却 ' + HOST_COOL_MS + 'ms');
    setTimeout(() => hostPump(b), HOST_COOL_MS + 50);
  }
}

// 单片上游请求硬上限：超过就判失败交给播放器，而不是继续重试把源站配额打光
const SEG_REQ_BUDGET = 3;
const LB_HOSTS = /222\.169\.85\.8/; // 一半请求落空后端的源站，用双路赛跑
async function raceSeg(u) {
  const p1 = fetchSegOnce(u).then((b) => ({ b }), (e) => ({ e }));
  const p2 = new Promise((r) => setTimeout(r, 300)).then(() => fetchSegOnce(u).then((b) => ({ b }), (e) => ({ e })));
  const a = await p1;
  if (a.b) return a.b;
  const b2 = await p2;
  if (b2.b) return b2.b;
  throw b2.e || a.e || new Error('race failed');
}
function mediaGuard(buf) {
  if (isPlaylistBytes(buf)) throw new Error('not media (playlist ' + buf.length + 'B)');
  if (looksLikeErrorBytes(buf)) throw new Error('not media (' + buf.length + 'B)');
  return buf;
}
async function fetchSegOnce(u) {
  // 墙钟上限按分片时长给余量（至少 9s，约 2 倍时长），只砍真正的慢滴 outlier
  const dur = segDurOf(u) || 6;
  const deadlineMs = Math.max(9000, Math.min(15000, dur * 1000 * 2));
  const r = await getWithRedirects(u, 12000, 5, { connection: 'close' }, deadlineMs);
  const rs = r.res;
  if (rs.statusCode !== 200) { rs.resume(); throw new Error('HTTP ' + rs.statusCode); }
  return mediaGuard(await readAllDeadline(rs, deadlineMs));
}
function segDurOf(u) { const i = PF.segs.findIndex((x) => x.u === u); return i >= 0 ? PF.segs[i].dur : 0; }
function noteSegSpeed(host, bytes, ms, dur) {
  if (!ms || !dur || !bytes) return;
  const b = hostB(host);
  const needKbps = (bytes * 8) / (dur * 1000);
  const gotKbps = (bytes * 8) / ms;
  const onAt = needKbps * 1.35;   // 低于码率 1.35 倍 → 单连接喂不动，开双连接
  const offAt = needKbps * 2.2;   // 高于码率 2.2 倍 → 富余，收双连接（滞回带避免抖动）
  if (gotKbps < onAt) {
    if (!b.par) log('[host] ' + host + ' 单连接 ' + Math.round(gotKbps) + 'kbps < 开阀' + Math.round(onAt) + 'kbps(码率' + Math.round(needKbps) + '×1.35)，启用双连接');
    b.par = 1; b.parHoldUntil = Date.now() + 20000;   // 开启后至少保持 20s，避免来回抖动
  } else if (b.par && gotKbps > offAt && Date.now() > (b.parHoldUntil || 0)) {
    b.par = 0; console.log('[host] ' + host + ' 单连接 ' + Math.round(gotKbps) + 'kbps > 关阀' + Math.round(offAt) + 'kbps(码率' + Math.round(needKbps) + '×2.2)，收回双连接');
  }
}
// 双连接只在"单连接实测喂不动"时启用，仍受 host 令牌桶约束
async function downloadSegTwo(u) {
  const pr = await getWithRedirects(u, 12000, 3, { range: 'bytes=0-0' });
  const rs = pr.res;
  if (rs.statusCode !== 206) { rs.resume(); throw new Error('no-range'); }
  await readAll(rs);
  const total = parseInt((String(rs.headers['content-range'] || '').split('/')[1] || '0'), 10);
  if (!total || total < SEG_PAR_MIN) throw new Error('no-range');
  const half = Math.ceil(total / 2);
  const parts = await Promise.all([fetchChunk(u, 0, half - 1, 1), fetchChunk(u, half, total - 1, 1)]);
  const buf = Buffer.concat(parts);
  if (buf.length < total) throw new Error('short ' + buf.length + '/' + total);
  return mediaGuard(buf);
}
// 探测分片总大小：返回 0 表示源不支持 Range
async function probeSegTotal(u) {
  const pr = await getWithRedirects(u, 12000, 3, { range: 'bytes=0-0' });
  const rs = pr.res;
  if (rs.statusCode !== 206) { rs.resume(); return 0; }
  const total = parseInt((String(rs.headers['content-range'] || '').split('/')[1] || '0'), 10);
  try { await readAll(rs); } catch (e) {}
  return total && total >= SEG_PAR_MIN ? total : 0;
}
// 多路分段：整片切成 n 段并发下载后拼接（源支持 Range 时用于突破单连限速）
async function downloadSegMulti(u, n, total) {
  if (!total) total = await probeSegTotal(u);
  if (!total) throw new Error('no-range');
  const part = Math.ceil(total / n);
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => {
    const a = i * part, b = Math.min(total - 1, (i + 1) * part - 1);
    return fetchChunk(u, a, b, 2);
  }));
  const buf = Buffer.concat(parts);
  if (buf.length < total) throw new Error('short ' + buf.length + '/' + total);
  return mediaGuard(buf);
}
async function downloadSeg(u, maxLanes) {
  const host = hostOfU(u);
  const b = hostB(host);
  let lastErr = null;
  // 关掉过的问题不是永久的：源站限流/抖动是临时的，冷却 120s 后重新尝试多连，
  // 否则一次失败就把这个 host 本进程内永久降成单连，「源喂不动 → 多连」这一级就再也不会发生。
  if (b.multi === false && b.multiRetryAt && Date.now() > b.multiRetryAt) { b.multi = undefined; b.multiRetryAt = 0; }
  // 通用多连：路数按分片大小自动算（每路约 180KB），小分片不浪费并发、大分片能喂满高码率
  if (b.multi !== false && !NO_PAR_HOSTS.test(host)) {
    const rels = [];
    const t0 = Date.now();
    try {
      const total = await probeSegTotal(u);
      if (!total) throw new Error('no-range');
      const lanes = Math.max(4, Math.min(maxLanes || 12, Math.ceil(total / 110000)));
      for (let i = 0; i < lanes; i++) rels.push(await hostAcquire(host, true));
      const buf = await downloadSegMulti(u, lanes, total);
      if (b.multi === undefined) { b.multi = true; log('[host] ' + host + ' 支持 Range，按分片大小自动多连（本次 ' + lanes + ' 路）'); }
      hostOk(host);
      noteSegSpeed(host, buf.length, Date.now() - t0, segDurOf(u));
      return buf;
    } catch (e) {
      if (/no-range/.test(e.message)) {
        if (b.multi === undefined) { b.multi = false; b.multiRetryAt = Date.now() + 120000; log('[host] ' + host + ' 不支持 Range，退回单连'); }
      } else if (/HTTP 404/.test(e.message)) {
        lastErr = e;
      } else {
        // 支持 Range 但拒绝并发（或被限流）：该 host 先关多连，避免每个分片都先失败一轮；
        // 120s 后再试一次（限流通常不是永久的）
        if (b.multi === undefined) { b.multi = false; b.multiRetryAt = Date.now() + 120000; log('[host] ' + host + ' 多连失败(' + e.message.slice(0, 40) + ')，退回单连'); }
        hostFail(host); lastErr = e;
      }
    } finally { rels.forEach((r) => r()); }
  }
  for (let attempt = 0; attempt < SEG_REQ_BUDGET; attempt++) {
    const is404 = () => /HTTP 404/.test(String((lastErr && lastErr.message) || ''));
    if (attempt > 0 && !is404()) await sleepMs(250 * attempt);
    try {
      if (b.par && (BIG_HOSTS.test(host) || b.active + 2 <= b.limit)) {
        const rel1 = await hostAcquire(host, true, BIG_HOSTS.test(host));
        const rel2 = await hostAcquire(host, true, BIG_HOSTS.test(host));
        const t0 = Date.now();
        try {
          const buf = await downloadSegTwo(u);
          hostOk(host);
          noteSegSpeed(host, buf.length, Date.now() - t0, segDurOf(u));
          return buf;
        } catch (e) { if (!/no-range|HTTP 404/.test(e.message)) hostFail(host); lastErr = e; }
        finally { rel1(); rel2(); }
      }
      const rel = await hostAcquire(host, true);
      const t0 = Date.now();
      try {
        const buf = LB_HOSTS.test(host) ? await raceSeg(u) : await fetchSegOnce(u);
        hostOk(host);
        noteSegSpeed(host, buf.length, Date.now() - t0, segDurOf(u));
        return buf;
      } catch (e) { if (!is404()) hostFail(host); lastErr = e; }
      finally { rel(); }
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('segment failed');
}

// ---- 生产者：水位驱动的下载泵（照 单FIFO 方案：分片连续预取、水位到 TARGET 就停）
// TARGET_SEC = min(DELAY_CAP_SEC, 缓存容量/码率×0.9)；这里 DELAY_CAP 取 20s（延迟换流畅）
const PIPE = { targetSec: process.env.NTV_NO_PREFETCH ? 0 : 40, maxInflight: 2, slowLimit: 2 };
const PF = { segs: [], pumps: 0, slow: 0, failSet: new Map(), playServed: false };  // url -> 可重试时间戳
function parseSegsWithDur(text, baseUrl) {
  const out = []; let dur = null;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || null; continue; }
    if (t.charAt(0) === '#') continue;
    try { out.push({ u: new URL(t, baseUrl).toString(), dur: dur || 6 }); } catch (e) {}
    dur = null;
  }
  return out;
}
function pfCachedSec() {
  let n = 0;
  for (const s2 of PF.segs) if (segCachePeek(s2.u)) n += s2.dur;
  return n;
}
const PF_WORKERS = 3;
async function pfWorker() {
  let fetched = 0;
  while (true) {
    if (pfCachedSec() >= PIPE.targetSec) break;
    let next = null;
    for (let i = PF.segs.length - 1; i >= 0; i--) {
      const s2 = PF.segs[i];
      if (!segCachePeek(s2.u) && (PF.failSet.get(s2.u) || 0) < Date.now()) { next = s2; break; }
    }
    if (!next) break;
    PF.failSet.set(next.u, Date.now() + 20000);
    const t0 = Date.now();
    try { await segFetch(next.u, true); fetched++; PF.failSet.delete(next.u); }
    catch (e) { PF.slow++; PF.failSet.set(next.u, Date.now() + 8000); }
    const took = Date.now() - t0;
    if (took > next.dur * 1000) { PF.slow++; } else { PF.slow = 0; }
    if (PF.slow >= PIPE.slowLimit) break;
    if (fetched > 6) break;
  }
  return fetched;
}
async function pfPump() {
  // （原门控已取消：长分片农场源必须起播即预取，否则永远贴在直播边缘）
  if (PF.pumps > 0) return;     // 已有泵在跑，由它自己看新的 PF.segs，避免多泵抢带宽
  PF.pumps++;
  let fetched = 0;
  try {
    const rs = await Promise.all([pfWorker(), pfWorker(), pfWorker()]);
    fetched = rs.reduce((a, b) => a + b, 0);
  } finally { PF.pumps--; }
  if (fetched > 0) log('[pf] pump done: fetched=' + fetched + ' cached=' + pfCachedSec().toFixed(1) + 's failSet=' + PF.failSet.size);
}
function prefetchSegments(originalText, baseUrl, cut) {
  // 183 两节点是单连接吃满带宽的 tsfile 源：预取会抢当前分片带宽，实测关闭后 fps 由 11→25
  if(/183\.239\.248\.218|183\.237\.95\.108/.test(String(baseUrl))){ PF.segs=[]; PF.playServed=false; return; }
  PF.segs = parseSegsWithDur(originalText, baseUrl);
  // 轮播台从直播位置起播：预取也只取该位置之后的分片，避免白拉片头抢带宽
  if (cut > 0 && PF.segs.length) {
    let acc = 0, k = 0;
    while (k < PF.segs.length && acc + PF.segs[k].dur <= cut) { acc += PF.segs[k].dur; k++; }
    PF.segs = PF.segs.slice(k);
  }
  if (!PF.segs.length) PF.playServed = false;
  PF.slow = 0;
  // 播放列表已滚动：清掉不在当前列表里的失败记录，避免无限增长/永久跳过
  const cur = new Set(PF.segs.map((s2) => s2.u));
  for (const k of PF.failSet) if (!cur.has(k)) PF.failSet.delete(k);
  pfPump();
}
// 播放列表专用：上游池 TTFB 实测 0.6s / 15.6s / 超时 三态抖动，单次请求几乎必被拖死。
// 改为短超时多试：每次 6s，最多 3 次，命中快路径就立即返回。
function fetchPlaylistText(target, attempts, perAttempt, maxBytes) {
  const n = attempts || 3;
  const tmo = perAttempt || 6000;
  const cap = maxBytes || 16384;
  let attempt = 0;
  const tryOne = () => new Promise((resolve, reject) => {
    attempt++;
    getWithRedirects(target, tmo, 5, attempt > 1 ? { connection: 'close' } : null).then(({ res: up, url: finalUrl }) => {
      if (up.statusCode !== 200) { up.resume(); throw new Error('HTTP ' + up.statusCode); }
      const parts = [];
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        const text = Buffer.concat(parts).toString('utf-8');
        if (!isHls(Buffer.concat(parts))) reject(new Error('not hls'));
        else resolve({ text, finalUrl });
      };
      up.on('data', (c) => {
        parts.push(c);
        const head = Buffer.concat(parts);
        if (head.length > cap) { up.destroy(); finish(); }
      });
      up.on('end', finish);
      up.on('error', () => { if (!done) { done = true; reject(new Error('stream err')); } });
    }).catch(reject);
  });
  const loop = () => tryOne().catch((e) => {
    if (attempt >= n) throw e;
    return new Promise((r) => setTimeout(r, 150)).then(loop);
  });
  if (LB_HOSTS.test(target)) {
    return Promise.any([loop(), new Promise((r) => setTimeout(r, 350)).then(loop)]);
  }
  return loop();
}

// 播放列表短时缓存 + 同 URL 去重：预检刚拉过的列表，播放器随后再请求时立即返回，
// 省掉一次 6~15s 的上游 TTFB（实测这是启动慢的主要来源）。
const PL_CACHE = new Map();
const PL_INFLIGHT = new Map();
function plCacheGet(u) {
  const v = PL_CACHE.get(u);
  // 短窗口源（如 xha：3 片×1s）下 5s 缓存会让播放器拿到整个已过期的窗口，
  // hls.js 只能重置时间轴 → 表现为“转圈后乱跳”。改成 0.9s，只保留同一瞬间的并发去重。
  if (v && Date.now() - v.t < 900) return v;
  return null;
}
function plCacheSet(u, text, finalUrl) {
  PL_CACHE.set(u, { text, finalUrl, t: Date.now() });
  if (PL_CACHE.size > 24) PL_CACHE.delete(PL_CACHE.keys().next().value);
}
function getPlaylistCached(u, maxBytes) {
  const key = maxBytes ? (u + '|' + maxBytes) : u;
  const hit = plCacheGet(key);
  if (hit) return Promise.resolve({ text: hit.text, finalUrl: hit.finalUrl });
  const inf = PL_INFLIGHT.get(key);
  if (inf) return inf;
  const p = fetchPlaylistText(u, 2, 9000, maxBytes).then((r) => {
    plCacheSet(key, r.text, r.finalUrl);
    return r;
  }).finally(() => PL_INFLIGHT.delete(key));
  PL_INFLIGHT.set(key, p);
  return p;
}

// ---- 青岛广电（当红云 DHYPlayer / ARCVIDEO-PROTECTED）
// 分片头 18 字节 ARCVIDEO-PROTECTED；n[19]=块长，n[20..23]=BE32 总长，n[32]+1=块数因子；
// u=min((n[32]+1)*n[19], total)，头内 [u+28,u+44) 是 16 字节种子；用固定 key 解种子得二级 key，
// 再用二级 key 解 [28..] 的正文（AES-128-CBC + 全零 IV、无 PKCS7）。实测 6 个频道全部解出可解码 TS。
const QTV_KEY = Buffer.from('7164786d746f74746172637669646574', 'hex');
const QTV_ZERO_IV = Buffer.alloc(16, 0);
function qtvAesDec(data, key) {
  const d = crypto.createDecipheriv('aes-128-cbc', key, QTV_ZERO_IV);
  d.setAutoPadding(false);
  return Buffer.concat([d.update(data), d.final()]);
}
function qtvDecrypt(buf) {
  if (!buf || buf.length < 60) return buf;
  if (buf.slice(0, 18).toString('latin1') !== 'ARCVIDEO-PROTECTED') return buf;
  const blockLen = buf[19];
  const total = ((buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23]) >>> 0;
  const o = (buf[32] + 1) * blockLen;
  const u = Math.min(o, total);
  const t2 = qtvAesDec(buf.slice(u + 28, u + 44), QTV_KEY);
  const i16 = 16 * Math.floor((total + 15) / 16);
  let body;
  if (o < i16) {
    const b = Buffer.alloc(i16);
    buf.copy(b, 0, 28, 28 + o);
    buf.copy(b, o, 44 + o, 44 + i16);
    body = b;
  } else {
    body = Buffer.from(buf.slice(28, 28 + total));
  }
  const dec = qtvAesDec(body, t2);
  // CBC 无 PKCS7，末块补 0 到 16 字节对齐，尾部残留 4~12 字节垃圾会让 hls.js 报 fragParsingError；按 188(TS 包长)裁剪
  return dec.length % 188 ? dec.slice(0, dec.length - (dec.length % 188)) : dec;
}
function isQtv(target) {
  return /video10\.qtv\.com\.cn/i.test(target);
}
function qtvSegFetch(target) {
  const hit = segCacheGet(target);
  if (hit) return Promise.resolve(hit);
  const inf = SEG_INFLIGHT.get(target);
  if (inf) return inf;
  const p = (async () => {
    const { res: r2 } = await getWithRedirects(target, 25000);
    if (r2.statusCode !== 200) { r2.resume(); throw new Error('HTTP ' + r2.statusCode); }
    const parts = [];
    for await (const c of r2) parts.push(c);
    const buf = qtvDecrypt(Buffer.concat(parts));
    SEG_CACHE.set(target, { buf, t: Date.now() });
    if (SEG_CACHE.size > SEG_CACHE_MAX) SEG_CACHE.delete(SEG_CACHE.keys().next().value);
    return buf;
  })();
  SEG_INFLIGHT.set(target, p);
  return p.finally(() => SEG_INFLIGHT.delete(target));
}
// 源预检：并发探测各源"能不能起播"，并实测一段数据的下载速度，供 UI 秒级选出可用源，
// 避免盲用 #1 后等 20~60 秒才换源。
async function probeOne(src) {
  const t0 = Date.now();
  const host = hostOfU(src);
  const rel = await hostAcquire(host, true);
  try {
    const lb = LB_HOSTS.test(host);
    // 负载均衡型源站首包 0.1–10s 抖动，探测必须给足超时并允许多试，否则"首选 HD 源"会被误判成死源，
    // 一降级就退到 4:3 的 SD 源——这正是之前画幅来回跳的直接原因。
    const { text, finalUrl } = await fetchPlaylistText(src, lb ? 3 : 2, lb ? 12000 : 7000).then((r) => { plCacheSet(src, r.text, r.finalUrl); return r; });
    // 嵌套 master（如咪咕 /migu）：第一层是 #EXT-X-STREAM-INF 列表，之前会把 variant 的 m3u8
    // 当成分片内容去下载，判定成 not-media → 可用源被误判死。这里按「分辨率优先、其次带宽」
    // 跟进一层 variant，再用它做真实测速与分辨率识别（缓存仍保留原始 master 文本给播放端）。
    let mtext = text, murl = finalUrl;
    if (/^#EXT-X-STREAM-INF/m.test(mtext)) {
      const ls = mtext.split(/\r?\n/);
      let bestScore = -1, bestUrl = '';
      for (let i = 0; i < ls.length; i++) {
        const t0 = ls[i].trim();
        if (t0.indexOf('#EXT-X-STREAM-INF') !== 0) continue;
        let v = '';
        for (let j = i + 1; j < ls.length; j++) { const x = ls[j].trim(); if (x && x.charAt(0) !== '#') { v = x; break; } }
        if (!v) continue;
        const bw = parseInt((t0.match(/BANDWIDTH=(\d+)/) || [])[1] || '0', 10);
        const rh = parseInt((t0.match(/RESOLUTION=\d+x(\d+)/) || [])[1] || '0', 10);
        const score = rh * 1e9 + bw;
        if (score > bestScore) { bestScore = score; try { bestUrl = new URL(v, murl).toString(); } catch (e) {} }
      }
      if (bestUrl) {
        try {
          const r2 = await fetchPlaylistText(bestUrl, 2, 7000);
          if (r2 && r2.text && !/^#EXT-X-STREAM-INF/m.test(r2.text)) { mtext = r2.text; murl = r2.finalUrl || bestUrl; }
        } catch (e) {}
      }
    }
    const segs = parseSegsWithDur(mtext, murl);
    if (!segs.length) throw new Error('no-seg');
    // 连测两片：只测一片会把"偶发成功"的源当成好源，选过去就卡
    const picks = [segs[segs.length - 1], segs[Math.max(0, segs.length - 2)]].filter((x, i, a) => a.indexOf(x) === i);
    let minKbps = Infinity, segMs = 0, dims = null, needKbps = 0;
    for (const seg of picks) {
      const tries = lb ? 4 : 1;
      let got = false;
      for (let i = 0; i < tries && !got; i++) {
        if (i) await sleepMs(200);
        try {
          const t1 = Date.now();
          const r = await getWithRedirects(seg.u, lb ? 14000 : 9000, 5, {});
          if (r.res.statusCode >= 400) { const c = r.res.statusCode; r.res.resume(); throw new Error('seg ' + c); }
          const _cl = parseInt(r.res.headers['content-length'] || '0', 10);
          const buf = await readLimited(r.res, 524288);
          if (!buf.length || isPlaylistBytes(buf) || looksLikeErrorBytes(buf)) throw new Error('not-media');
          const ms = Math.max(1, Date.now() - t1);
          segMs += ms;
          minKbps = Math.min(minKbps, Math.round(buf.length * 8 / ms));
          if (_cl > 524288 && seg.dur) needKbps = Math.max(needKbps, Math.round(_cl * 8 / 1000 / seg.dur));
          if (!dims) dims = parseTsDims(buf);
          got = true;
        } catch (e) { if (i === tries - 1) throw e; }
      }
    }
    hostOk(host);
    return { ok: true, totalMs: Date.now() - t0, segMs, kbps: minKbps, need: needKbps, w: dims ? dims.w : 0, h: dims ? dims.h : 0, codec: (dims && dims.codec) || '' };
  } catch (e) {
    hostFail(host);
    return { ok: false, reason: e && e.message ? e.message : 'err' };
  } finally { rel(); }
}
// ---- 从 512KB 采样里解出真实分辨率（H264 SPS / MPEG2 sequence header）
// 标签全是假的（720p 标称可能真 1080p，SD 标称可能真 1080p），选源必须以解码宽高为准
function Bits(buf, pos) { this.b = buf; this.p = pos; }
Bits.prototype.u1 = function () { var v = (this.b[this.p >> 3] >> (7 - (this.p & 7))) & 1; this.p++; return v; };
Bits.prototype.u = function (n) { var v = 0; for (var i = 0; i < n; i++) v = (v << 1) | this.u1(); return v; };
Bits.prototype.ue = function () { var z = 0; while (this.u1() === 0 && z < 32) z++; if (!z) return 0; return (1 << z) - 1 + this.u(z); };
Bits.prototype.se = function () { var k = this.ue(); return (k & 1) ? (k + 1) / 2 : -(k / 2); };
function unescapeNal(b, s, e) {
  var out = [];
  for (var i = s; i < e; i++) {
    if (i + 2 < e && b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 3) { out.push(0, 0); i += 2; }
    else out.push(b[i]);
  }
  return Buffer.from(out);
}
function spsDims(b, s, e) {
  try {
    var nal = unescapeNal(b, s, e);
    var r = new Bits(nal, 0);
    var prof = r.u(8); r.u(8); r.u(8); r.ue();
    var chroma = 1;
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].indexOf(prof) >= 0) {
      chroma = r.ue();
      if (chroma === 3) r.u(1);
      r.ue(); r.ue(); r.u(1);
      if (r.u(1)) { var n = chroma !== 3 ? 8 : 12; for (var i = 0; i < n; i++) { var last = 8, next = 8; if (next !== 0) { for (var k = 0; k < (i === 0 ? 16 : 64); k++) { if (next !== 0) { var d = r.se(); next = (last + d + 256) % 256; } last = next === 0 ? last : next; } } } }
    }
    r.ue();
    var poc = r.ue();
    if (poc === 0) r.ue();
    else if (poc === 1) { r.u(1); r.se(); r.se(); var cyc = r.ue(); for (var j = 0; j < cyc; j++) r.se(); }
    r.ue(); r.u(1);
    var wmbs = r.ue() + 1, hmbs = r.ue() + 1;
    var fmo = r.u(1);
    if (!fmo) r.u(1);
    r.u(1);
    var cl = 0, cr = 0, ct = 0, cb = 0;
    if (r.u(1)) { cl = r.ue(); cr = r.ue(); ct = r.ue(); cb = r.ue(); }
    var h = (2 - fmo) * hmbs * 16 - (ct + cb) * 2 * (2 - fmo);
    var w = wmbs * 16 - (cl + cr) * 2;
    if (w >= 300 && h >= 200 && w < 5000 && h < 3000) return { w: w, h: h };
  } catch (e) {}
  return null;
}
function mpeg2Dims(b, s) {
  if (s + 8 > b.length) return null;
  var w = (b[s] << 4) | (b[s + 1] >> 4);
  var h = ((b[s + 1] & 15) << 8) | b[s + 2];
  if (w >= 300 && h >= 200 && w < 5000 && h < 3000) return { w: w, h: h };
  return null;
}
function parseTsDims(buf) {
  if (!buf || buf.length < 200) return null;
  for (var i = 0; i + 4 < buf.length; i++) {
    if (buf[i] !== 0 || buf[i + 1] !== 0 || buf[i + 2] !== 1) continue;
    var t = buf[i + 3] & 0x1f;
    if (t === 7) { var r1 = spsDims(buf, i + 4, Math.min(buf.length, i + 400)); if (r1) { r1.codec = 'h264'; return r1; } }
    if ((buf[i + 3] & 0xff) === 0xB3) { var r2 = mpeg2Dims(buf, i + 4); if (r2) { r2.codec = 'mpeg2'; return r2; } }
  }
  return null;
}
// 只读到上限就断开：预检只需要判断"有没有媒体字节"，绝不能把整片拉下来
function readLimited(stream, limit) {
  return new Promise((resolve) => {
    const chunks = [];
    let got = 0, done = false;
    const fin = () => { if (done) return; done = true; resolve(Buffer.concat(chunks)); };
    stream.on('data', (d) => {
      chunks.push(d); got += d.length;
      if (got >= limit) { try { stream.destroy(); } catch (e) {} fin(); }
    });
    stream.on('end', fin);
    stream.on('error', fin);
    setTimeout(() => { try { stream.destroy(); } catch (e) {} fin(); }, 7000);
  });
}
function serveProbe(u, res) {
  const list = (u.searchParams.get('u') || '').split('|').filter((x) => /^https?:\/\//.test(x));
  Promise.all(list.map(probeOne)).then((results) => {
    let best = -1, bestKbps = -1;
    results.forEach((r, i) => {
      if (r.ok && r.kbps > bestKbps) { bestKbps = r.kbps; best = i; }
    });
    const body = JSON.stringify({ best, results });
    res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }));
    res.end(body);
  }).catch(() => { res.writeHead(500, CORS); res.end('probe error'); });
}
// ---- 日照（rzw）签名刷新：channel.php 每次签发带 _upt 的 CDN 地址，静态写死会过期 ----
let rzCache = { t: 0, list: null };
function rzFetchList(cb) {
  const now = Date.now();
  if (rzCache.list && now - rzCache.t < 30000) { cb(null, rzCache.list); return; }
  const req = https.get({ host: 'mapi.rzw.com.cn', path: '/api/v1/channel.php', headers: { 'User-Agent': UA, 'Referer': 'https://www.rzw.com.cn/' } }, (r) => {
    let b = ''; r.on('data', (d) => b += d);
    r.on('end', () => { try { const j = JSON.parse(b); rzCache.list = j; rzCache.t = now; cb(null, j); } catch (e) { cb(e); } });
  });
  req.on('error', cb);
  req.setTimeout(8000, () => { req.destroy(); cb(new Error('rz timeout')); });
}
// ============ 深圳广电 sztv.com.cn 动态签名签发 ============
const SZ_LIVE_IDS = {
  '都市频道':  'ZwxzUXr', '都市': 'ZwxzUXr',
  '电视剧频道':'4azbkoY', '电视剧': '4azbkoY',
  '少儿频道':  '1SIQj6s', '少儿': '1SIQj6s',
  '深圳卫视':  'AxeFRth', '卫视': 'AxeFRth',
  '卫视4K':    'R77mK1v',
  '宜和购物':  'BJ5u5k2', '购物': 'BJ5u5k2',
  '国际频道':  'sztvgjpd', '国际': 'sztvgjpd',
  '移动电视':  'wDF6KJ3', '移动': 'wDF6KJ3',
};
const SZ_SECRET = 'lJHdTVmdpxkd0V3Y3EDMy0WYlJHR81WY';
const SZ_HK_B64 = 'ygWZiZTOnlTby1Ga2AnNwZzdvpWZ==wNnlHe6BDcilzd5tWNxR2Yl52a';
const SZ_TPL_B64 = '1e9t0e9R3e9B';
const SZ_API = 'https://hls-api.sztv.com.cn/getCutvHlsLiveKey';
const SZ_SERVER = 'https://sztv-live.sztv.com.cn';
const SZ_CACHE = new Map();    // liveId -> { url, exp }，30s 缓存

// 深圳签名所需：Z 函数（自定义 Base64 解码）+ 固定密钥/模板预解码
function _b64Latin1(s) { try { return Buffer.from(s, 'base64').toString('latin1'); } catch(e){ return ''; } }
function _szZ(a) { if(typeof a!=='string') a=String(a); var b=a.length-Math.floor(a.length/2);a=a.substr(b)+a.substr(0,b);return _b64Latin1(a.split('').reverse().join('')); }
const _SZ_HK = _szZ(SZ_HK_B64);    // "ejow6p6p6hmrm9g96beh2knecdq5kyw9bp0zxyg7"
const _SZ_TPL = _szZ(SZ_TPL_B64);  // "{K}{P}{t}"
const _SZ_SECRET_Z = _szZ(SZ_SECRET);

function _szFetchKey(liveId, cb) {
  const t = Math.floor(Date.now()/1000);
  const token = crypto.createHash('md5').update(String(t)+liveId+_SZ_SECRET_Z, 'utf8').digest('hex');
  const url = SZ_API + '?t=' + t + '&id=' + liveId + '&token=' + token + '&at=1';
  https.get(url, { headers: { 'User-Agent': UA, 'Referer': 'https://www.sztv.com.cn/' } }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      let raw = d.trim();
      if (raw.startsWith('"')) try { raw = JSON.parse(raw); } catch(e) {}
      cb(null, raw);
    });
  }).on('error', cb);
}

function _szBuildSigned(liveId, cb) {
  // 查缓存
  const hit = SZ_CACHE.get(liveId);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url); return; }

  _szFetchKey(liveId, (e, encrypted) => {
    if (e || !encrypted) { cb(e || new Error('no key')); return; }
    const decrypted = _szZ(encrypted);  // "qrhasbm" 这种 m3u8 文件名
    const hexT = Math.floor((Date.now() + 2*3600*1000) / 1000).toString(16);
    const relPath = '/' + liveId + '/500/' + decrypted + '.m3u8';
    const signSrc = _SZ_TPL.replace('{K}', _SZ_HK).replace('{P}', relPath).replace('{t}', hexT);
    const sign = crypto.createHash('md5').update(signSrc, 'utf8').digest('hex');
    const url = SZ_SERVER + relPath + '?sign=' + sign + '&t=' + hexT;
    SZ_CACHE.set(liveId, { url, exp: Date.now() + 10000 });
    console.log('[sz] ' + liveId + ' -> ' + url.slice(0, 90));
    cb(null, url);
  });
}

function serveSz(u, res) {
  const c = u.searchParams.get('c') || '';
  const liveId = SZ_LIVE_IDS[c] || SZ_LIVE_IDS[c.trim()];
  if (!liveId) {
    res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('unknown channel: ' + c + '\navailable: ' + Object.keys(SZ_LIVE_IDS).join(','));
    return;
  }
  _szBuildSigned(liveId, (e, url) => {
    if (e || !url) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('sz sign failed: ' + (e && e.message));
      return;
    }
    res.writeHead(302, Object.assign({}, CORS, { 'location': url }));
    res.end();
  });
}

// ===== CCTV 官方直播（vdnx v3 接口）=====
// authKey 公式逆向自 liveplayer.js：ms-rand3-md5(channel+ms+rand3+SALT)，其 setH5Str 即标准 MD5
const CCTV_SALT = 'a4220a71b31746908fa3e7fdd7a6852a';
const CCTV_CACHE = new Map();   // channel -> { url, exp }
function _cctvAuthKey(ch, ms) {
  let r = Math.floor(Math.random() * 1000); if (r - 100 < 0) r += 100;
  const sig = crypto.createHash('md5').update(String(ch) + String(ms) + String(r) + CCTV_SALT, 'utf8').digest('hex');
  return String(ms) + '-' + r + '-' + sig;
}
function _cctvResolve(ch, cb) {
  const hit = CCTV_CACHE.get(ch);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url); return; }
  const ms = Date.now();
  const api = 'https://vdnx.live.cntv.cn/api/v3/vdn/live?channel=' + encodeURIComponent(ch) + '&vn=1&pdrm=1&uid=&hbss=' + ms;
  const headers = { 'User-Agent': UA, 'Referer': 'https://tv.cctv.com/', 'auth-key': _cctvAuthKey(ch, ms) };
  https.get(api, { headers }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      let o = null; try { o = JSON.parse(d); } catch (e) {}
      const m3u8 = o && ((o.manifest && o.manifest.hls_cdrm) || (o.backup && o.backup.hls_cdrm));
      if (!m3u8) { cb(new Error('cctv ' + ch + ' status=' + (o && o.status) + ' ' + ((o && o.tip_msg) || ''))); return; }
      _cctvPickVariant(m3u8, (e2, finalUrl) => {
        CCTV_CACHE.set(ch, { url: finalUrl, exp: Date.now() + 60000 });
        console.log('[cctv] ' + ch + ' -> ' + finalUrl.slice(0, 84));
        cb(null, finalUrl);
      });
    });
  }).on('error', cb);
}
// 若返回的是多码率主清单，取第一个(最高码率)变体的媒体清单，避免 probe 把变体当分片判成 not-media
function _cctvPickVariant(master, cb) {
  https.get(master, { headers: { 'User-Agent': UA } }, r => {
    if (r.statusCode >= 400) { r.resume(); cb(null, master); return; }
    let d = ''; r.on('data', c => { if (d.length < 8000) d += c; });
    r.on('end', () => {
      const lines = d.split(/\r?\n/).map(s => s.trim());
      let vi = -1;
      for (let i = 0; i < lines.length; i++) { if (lines[i].indexOf('#EXT-X-STREAM-INF') === 0) { vi = i; break; } }
      if (vi >= 0) {
        for (let j = vi + 1; j < lines.length; j++) {
          const t = lines[j];
          if (t && t.charAt(0) !== '#') {
            try { cb(null, new URL(t, master).toString()); return; } catch (e) {}
          }
        }
      }
      cb(null, master);
    });
  }).on('error', () => cb(null, master));
}

function serveCctv(u, res) {
  const c = (u.searchParams.get('c') || 'cctv2').trim();
  _cctvResolve(c, (e, m3u8) => {
    if (e || !m3u8) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('cctv resolve failed: ' + (e && e.message));
      return;
    }
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(m3u8) }));
    res.end();
  });
}

// ===== 西海岸传媒（黄岛台）官方 App 接口 =====
// iqilu 302 与 91kds 两个老源现已不可用（91kds 域名被挪作广告页；iqilu 302 是山东移动专属 CDN，跨省访问一律挂起）。
// App 接口每次签发 litenews/100ycdn 的会话流，才是当前真正在用的地址。
const XHA_API = 'https://app.litenews.cn/v1/app/play/tv/live?orgid=';
const XHA_CACHE = new Map();   // org:key -> { url, exp }
function _xhaResolve(org, key, cb) {
  const ck = org + ':' + key;
  const hit = XHA_CACHE.get(ck);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url); return; }
  const rq = https.get(XHA_API + org, { headers: { 'User-Agent': UA, 'Referer': 'http://www.qwmedia.cn/tv.html?tv' }, timeout: 6000 }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      let o = null;
      try { o = JSON.parse(d); } catch (e) {
        try { const a = d.indexOf('('), b = d.lastIndexOf(')'); o = JSON.parse(d.slice(a + 1, b)); } catch (e2) {}
      }
      const list = (o && o.data) || [];
      // key 可以是频道 id，也可以是频道名片段（机构号不同的台，id 无规律，按名字更稳）
      let item = null;
      for (const x of list) { if (String(x.id) === key) { item = x; break; } }
      if (!item) { for (const x of list) { if (x && x.name && String(x.name).indexOf(key) >= 0) { item = x; break; } } }
      const m3u8 = item && item.stream;
      if (!m3u8) { cb(new Error('xha org=' + org + ' key=' + key + ' no stream')); return; }
      XHA_CACHE.set(ck, { url: m3u8, exp: Date.now() + 60000 });
      console.log('[xha] ' + org + '/' + key + ' -> ' + m3u8.slice(0, 84));
      cb(null, m3u8);
    });
  });
  rq.on('timeout', () => { rq.destroy(new Error('xha timeout')); });
  rq.on('error', cb);
}
function serveXha(u, res) {
  const org = (u.searchParams.get('o') || '227').trim();
  const c = (u.searchParams.get('n') || u.searchParams.get('c') || '1').trim();
  _xhaResolve(org, c, (e, m3u8) => {
    if (e || !m3u8) {
      // 公司/校园网关会 RST app.litenews.cn（ECONNRESET）：签名机不可达，不代表台失效
      console.log('[xha][fail] org=' + org + ' n=' + c + ' : ' + (e && e.message));
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('xha resolve failed: ' + (e && e.message));
      return;
    }
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(m3u8) }));
    res.end();
  });
}

// ===== 山东广播电视台 齐鲁网直播签名源（/iqilu?c=<cid>&s=<slug>）=====
// 2026-12-22 打通。v.iqilu.com/live/<slug>/ 的播放器逻辑（time-shifting-local.js 的 b()/D()）：
//   1) GET pulse → {a: AES key, b: 签名盐}
//   2) s = md5(_pdCid + 毫秒 + b)
//   3) POST exchange?t=<毫秒>&s=<s>，body = AES-128-CBC({"channelMark":"<cid>"}, key=a, iv=utf8("0000000000000000")) 的 base64
//      必须带 Content-Type: text/plain + Content-Length + X-Requested-With: XMLHttpRequest
//      （缺 Content-Length 走 chunked → "参数类型不正确"；cid 传数字 → "md5 check fail!"）
//   4) 响应是同一套 AES 加密的 {"code":1,"data":"<带 k/t 签名的 m3u8>"}
// 实测签名为全国可达（深圳直连 200 + #EXTM3U + 分片正常）；"跨省挂起"只适用于 jsylivealone302 老域。
// cid 对照：sdtv 24581 / qlpd 24584 / typd 24587 / yspd 24590 / zypd 24593 / shpd 24596 /
//          nkpd 24599 / ggpd 24602 / sepd 24605
const IQILU_PULSE = 'https://feiying.litenews.cn/api/v1/auth/pulse';
const IQILU_EX = 'https://feiying.litenews.cn/api/v1/auth/exchange';
const IQILU_PAD = '0000000000000000';
const IQILU_CACHE = new Map();   // cid -> { url, exp }
function _iqiluPulse(slug, cb) {
  const rq = https.get(IQILU_PULSE, { headers: { 'User-Agent': UA, 'Referer': 'https://v.iqilu.com/live/' + slug + '/', 'Origin': 'https://v.iqilu.com', 'Accept': '*/*' }, timeout: 8000 }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      try {
        const j = JSON.parse(d);
        const a = j && j.data && j.data.a, b = j && j.data && j.data.b;
        if (!a || !b) { cb(new Error('iqilu pulse empty')); return; }
        cb(null, a, b);
      } catch (e) { cb(e); }
    });
  });
  rq.on('timeout', () => rq.destroy(new Error('iqilu pulse timeout')));
  rq.on('error', cb);
}
function _iqiluResolve(cid, slug, cb) {
  const hit = IQILU_CACHE.get(cid);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url); return; }
  _iqiluPulse(slug, (e, a, b) => {
    if (e) { cb(e); return; }
    const ms = Date.now();
    const s = crypto.createHash('md5').update(String(cid) + ms + b, 'utf8').digest('hex');
    let body;
    try {
      const c = crypto.createCipheriv('aes-128-cbc', Buffer.from(a, 'utf8'), Buffer.from(IQILU_PAD, 'utf8'));
      body = Buffer.concat([c.update(JSON.stringify({ channelMark: String(cid) }), 'utf8'), c.final()]).toString('base64');
    } catch (e2) { cb(e2); return; }
    const head = {
      'User-Agent': UA,
      'Referer': 'https://v.iqilu.com/live/' + slug + '/',
      'Origin': 'https://v.iqilu.com',
      'Accept': '*/*, text/plain, */*',
      'Content-Type': 'text/plain',
      'Content-Length': Buffer.byteLength(body),
      'X-Requested-With': 'XMLHttpRequest'
    };
    const rq = https.request(IQILU_EX + '?t=' + ms + '&s=' + s, { method: 'POST', headers: head, timeout: 10000 }, r => {
      let d = ''; r.on('data', x => d += x);
      r.on('end', () => {
        let real = null;
        try {
          const dec = crypto.createDecipheriv('aes-128-cbc', Buffer.from(a, 'utf8'), Buffer.from(IQILU_PAD, 'utf8'));
          const plain = Buffer.concat([dec.update(Buffer.from(d.trim(), 'base64')), dec.final()]).toString('utf8');
          const j = JSON.parse(plain);
          if (!(j && j.code === 1 && j.data)) { cb(new Error('iqilu exchange code=' + (j && j.code) + ' ' + (j && j.errmsg || ''))); return; }
          real = j.data;
        } catch (err) { cb(err); return; }
        IQILU_CACHE.set(cid, { url: real, exp: Date.now() + 45 * 1000 });   // 实测 streamlive302(21/ 路径) 签名约 20~30s 失效，缓存不能长
        console.log('[iqilu] ' + cid + '/' + slug + ' -> ' + real.slice(0, 90));
        cb(null, real);
      });
    });
    rq.on('timeout', () => rq.destroy(new Error('iqilu exchange timeout')));
    rq.on('error', cb);
    rq.write(body);
    rq.end();
  });
}
function serveIqilu(u, res) {
  const cid = (u.searchParams.get('c') || '').trim();
  const slug = (u.searchParams.get('s') || 'qlpd').trim();
  if (!/^\d+$/.test(cid) || !/^[a-z]{4}$/.test(slug)) {
    res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('iqilu bad c/s');
    return;
  }
  _iqiluResolve(cid, slug, (e, m3u8) => {
    if (e || !m3u8) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('iqilu resolve failed: ' + (e && e.message));
      return;
    }
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(m3u8) }));
    res.end();
  });
}
// ===== 海南网络广播电视台官方签名源（/hn?c=<channelCode>）====
const HN_API = 'https://ps.hnntv.cn/ps/livePlayUrl?appCode=&token=&channelCode=';
const HN_CACHE = new Map();
function _hnResolve(code, cb) {
  const hit = HN_CACHE.get(code);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url); return; }
  const q = https.get(HN_API + encodeURIComponent(code), { headers: { 'User-Agent': UA, 'Referer': 'https://www.hnntv.cn/live.html' }, timeout: 8000 }, r => {
    let d = '';
    r.on('data', c => d += c);
    r.on('end', () => {
      try {
        const j = JSON.parse(d);
        const url = j.resultSet && j.resultSet[0] && j.resultSet[0].url;
        if (r.statusCode !== 200 || !url) { cb(new Error('hn no stream')); return; }
        HN_CACHE.set(code, { url, exp: Date.now() + 30 * 60000 });
        cb(null, url);
      } catch (e) { cb(e); }
    });
  });
  q.on('timeout', () => q.destroy(new Error('hn resolve timeout')));
  q.on('error', cb);
}
function serveHn(u, res) {
  const code = (u.searchParams.get('c') || '').trim();
  if (!code) { res.writeHead(400, Object.assign({}, CORS)); res.end('hn bad channel'); return; }
  _hnResolve(code, (e, m3u8) => {
    if (e || !m3u8) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hn resolve failed: ' + (e && e.message));
      return;
    }
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(m3u8) }));
    res.end();
  });
}

// ===== 云图轮播台当前节目（/car?tvId=<contentId>）====
// 畅享TV/全聚合的轮播台不走 get_channel_source，而是取「当前正在播的那一集」的地址
const CAR_API = 'http://user.xiaoyouzb.net/p/get_current_carousel?tvId=';
const CAR_CACHE = new Map();
// 新版轮播接口返回 videoHtml（cj1nym 剧集页），真实 m3u8 由页面 JS 请求。
// Electron 直连该站会被系统层拦截，只能借系统 Edge 无头 + CDP 抓真实地址。
const EDGE_PORT = 9223;
const EDGE_DIR = path.join(os.tmpdir(), 'ntv-edge-resolve');
let edgeProc = null;
let edgeWaiters = null;
let carChain = Promise.resolve();
// 无头 Edge 只服务轮播台解析，普通频道不会启动它。
// 闲置 90 秒后自动回收，避免长期占用内存；下次解析时按需重新拉起。
let edgeLastUse = 0;
setInterval(() => {
  if (!edgeProc || !edgeLastUse) return;
  if (Date.now() - edgeLastUse <= 90000) return;
  const p = edgeProc;
  edgeProc = null;
  try { p.kill(); } catch (e) {}
}, 30000).unref();
function edgeExePath() {
  const cands = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return '';
}
function ensureEdge() {
  return new Promise((resolve, reject) => {
    if (edgeProc && !edgeProc.killed) return resolve();
    if (edgeWaiters) { edgeWaiters.push({ resolve, reject }); return; }
    edgeWaiters = [{ resolve, reject }];
    const exe = edgeExePath();
    if (!exe) { const w = edgeWaiters; edgeWaiters = null; w.forEach(x => x.reject(new Error('no edge'))); return; }
    edgeProc = spawn(exe, [
      '--headless=new', '--remote-debugging-port=' + EDGE_PORT,
      '--user-data-dir=' + EDGE_DIR, '--disable-gpu',
      '--mute-audio',
      '--ignore-certificate-errors', '--no-proxy-server', '--disable-quic',
      '--autoplay-policy=no-user-gesture-required',
      '--no-first-run', '--no-default-browser-check', 'about:blank'
    ], { windowsHide: true, stdio: 'ignore' });
    edgeProc.on('exit', () => { edgeProc = null; });
    let tries = 0;
    const poll = () => {
      http.get('http://127.0.0.1:' + EDGE_PORT + '/json/version', r => {
        r.resume();
        const w = edgeWaiters; edgeWaiters = null; w && w.forEach(x => x.resolve());
      }).on('error', () => {
        if (++tries > 60) { const w = edgeWaiters; edgeWaiters = null; w && w.forEach(x => x.reject(new Error('edge timeout'))); return; }
        setTimeout(poll, 250);
      });
    };
    setTimeout(poll, 300);
  });
}
function edgeGrabM3u8(pageUrl) {
  edgeLastUse = Date.now();
  return new Promise((resolve, reject) => {
    ensureEdge().then(() => {
      http.get('http://127.0.0.1:' + EDGE_PORT + '/json/list', r => {
        let d = ''; r.on('data', c => d += c);
        r.on('end', () => {
          let list = []; try { list = JSON.parse(d); } catch (e) {}
          const tab = list.find(x => x.type === 'page');
          if (!tab) return reject(new Error('no cdp page'));
          const WebSocket = require('ws');
          const ws = new WebSocket(tab.webSocketDebuggerUrl);
          let done = false;
          let fallback = '';
          let apiTried = false;
          let cdpId = 10;
          const finish = (e, u) => {
            if (done) return; done = true;
            edgeLastUse = Date.now();
            // 抓到地址后立刻离开播放页，避免无头 Edge 继续拉流占用带宽
            try { if (u) ws.send(JSON.stringify({ id: 3, method: 'Page.navigate', params: { url: 'about:blank' } })); } catch (x) {}
            setTimeout(() => { try { ws.close(); } catch (x) {} }, u ? 400 : 0);
            e ? reject(e) : resolve(u);
          };
          ws.on('open', () => {
            ws.send(JSON.stringify({ id: 1, method: 'Network.enable' }));
            ws.send(JSON.stringify({ id: 2, method: 'Page.navigate', params: { url: pageUrl } }));
          });
          ws.on('message', raw => {
            let m = null; try { m = JSON.parse(raw.toString()); } catch (e) {}
            if (!m) return;
            // 页面自己先请求的是 480 线路，先记下做兜底
            if (m.method === 'Network.requestWillBeSent') {
              const u = m.params.request.url;
              if (/\.m3u8(\?|$)/i.test(u) && !fallback) {
                fallback = u;
                setTimeout(() => { if (!done) finish(null, fallback); }, 6000);
              }
            }
            // 抓取剧集地址接口，里面同时给了 1080/720/480 三条线，取最高
            if (m.method === 'Network.responseReceived' && /episode\/url/i.test(m.params.response.url) && !apiTried) {
              apiTried = true;
              ws.send(JSON.stringify({ id: ++cdpId, method: 'Network.getResponseBody', params: { requestId: m.params.requestId } }));
            }
            if (m.id > 10 && m.result && m.result.body) {
              let body = null; try { body = JSON.parse(m.result.body); } catch (e) {}
              if (body) {
                const items = [];
                (function walk(o) {
                  if (!o || typeof o !== 'object') return;
                  if (o.url && (o.resolution || o.name || o.definition)) items.push(o);
                  for (const k of Object.keys(o)) walk(o[k]);
                })(body);
                if (items.length) {
                  items.sort((a, b) => (Number(b.resolution) || 0) - (Number(a.resolution) || 0));
                  finish(null, items[0].url);
                }
              }
            }
          });
          ws.on('error', e => finish(e));
          setTimeout(() => finish(new Error('grab timeout')), 25000);
        });
      }).on('error', reject);
    }).catch(reject);
  });
}
// 银河 zgyj_vod 轮播（花千骨、跨过鸭绿江、奔腾年代）：
// 取流地址由 playauth 接口动态签发，算法来自 APK 的 JS 插件。
const ZGYJ_KEY = 'fUw8mWqp0ih8KRPzmgHnoL4fx0X0N78o4Od6D4lFTV32S7uVa2mYSZjRofquHHU16gkpjvInD07bKwb05S0hlJYfYMmUyQprvoEqM2I8Dfe2oX0MTAJEg8DYDul6lJqg';
function _zgyjTime() {
  const d = new Date();
  const p = n => (n < 10 ? '0' + n : '' + n);
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function _zgyjMac() {
  const h = '0123456789ABCDEF';
  const g = [];
  for (let i = 0; i < 6; i++) g.push(h[Math.floor(Math.random() * 16)] + h[Math.floor(Math.random() * 16)]);
  return g.join(':');
}
function zgyjVod(originUrl, cb) {
  const b64 = originUrl.replace('http://zgyj_vod/', '');
  const ts = Math.floor(Date.now() / 1000);
  const str = ZGYJ_KEY.substring(ts % (ZGYJ_KEY.length - 19), (ts % (ZGYJ_KEY.length - 19)) + 20);
  const token = crypto.createHash('sha256').update(str + '86400').digest('hex') + '_' + ts + '_86400';
  const mac = _zgyjMac();
  const url = 'http://hecmcc-gvp-zy-vod.playauth.gitv.tv/gitv_vod_auth/' + b64 +
    '?playAuthToken=' + token + '&gAreaId=CHN&gAppChannel=DEFAULT&gSoftTermId=SMART_SPEAKER' +
    '&gManufacturer=vivo&gModel=V2185A&gMac=' + encodeURIComponent(mac) +
    '&gStbId=unknown&gOsType=android&gOsVersion=12&gApiLevel=32&gAppVersionCode=1482' +
    '&gAppVersionName=1.4.82&gDowngrade=NONEMERGENCY&gRomVersion=DEFAULT&gProductLineCode=GVP' +
    '&gTimestamp=' + _zgyjTime() + '&gRequests=1';
  const q = http.get(url, { headers: { 'User-Agent': 'okhttp/3.8.1' }, timeout: 10000 }, r => {
    let d = '';
    r.on('data', c => d += c);
    r.on('end', () => {
      let j = null; try { j = JSON.parse(d); } catch (e) {}
      const play = j && j.data && j.data.playUrl;
      if (j && j.code === 'A000000' && play) cb(null, play);
      else cb(new Error('zgyj auth ' + (j && j.code || r.statusCode)));
    });
  });
  q.on('timeout', () => q.destroy(new Error('zgyj timeout')));
  q.on('error', cb);
}
// CNTV「4K专区」的 4000 档是未加密 1920×1080（约 2.9 Mbps），比 h5e 的 720p 还高且不限时。
// 但它的 guid 与普通版不是一套，只能按剧名映射；没收录 4K 版的剧仍走 850/450。
const CNTV_4K = {
  '富春山居': '19cd6a9d9c1e4656b7022b74bfdf7af7',
};
const CNTV_4K_HOST = 'https://newcntv.qcloudcdn.com';
function carPick4k(title) {
  const m = String(title || '').match(/《([^》]+)》/);
  if (!m) return '';
  const guid = CNTV_4K[m[1]];
  return guid ? CNTV_4K_HOST + '/asp/hls/4000/0303000a/3/default/' + guid + '/4000.m3u8' : '';
}
// 探一个 m3u8 是否可用：200 且首个数据块就是 #EXTM3U
function carProbe(url, cb) {
  let done = false;
  const fin = ok => { if (done) return; done = true; cb(ok); };
  let rq;
  try {
    // 列表很小，首个数据块到齐就能判定，不必等响应结束（否则易被超时误判成不通）
    const lib = url.indexOf('https:') === 0 ? https : http;
    rq = lib.get(url, { headers: { 'User-Agent': UA }, timeout: 3000 }, r => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', c => {
        d += c;
        if (d.length >= 7) fin(r.statusCode === 200 && d.indexOf('#EXTM3U') >= 0);
      });
      r.on('end', () => fin(r.statusCode === 200 && d.indexOf('#EXTM3U') >= 0));
    });
  } catch (e) { fin(false); return; }
  rq.on('timeout', () => { rq.destroy(); fin(false); });
  rq.on('error', () => fin(false));
}
function carPickBest(url, cb) {
  const u850 = /\/asp\/hls\/450\//.test(url) && /\/450\.m3u8(\?|$)/.test(url)
    ? url.replace('/asp/hls/450/', '/asp/hls/850/').replace(/\/450\.m3u8(\?|$)/, '/850.m3u8$1')
    : '';
  if (!u850) { cb(url); return; }
  carProbe(u850, ok => cb(ok ? u850 : url));
}
function _carResolve(id, cb) {
  const hit = CAR_CACHE.get(id);
  if (hit && hit.exp > Date.now()) { cb(null, hit.url, hit.off || 0); return; }
  const q = http.get(CAR_API + encodeURIComponent(id), { headers: { 'User-Agent': UA }, timeout: 8000 }, r => {
    let d = '';
    r.on('data', c => d += c);
    r.on('end', () => {
      let j = null; try { j = JSON.parse(d); } catch (e) {}
      const cur = j && Array.isArray(j.data) ? j.data[0] : null;
      if (!cur) { cb(new Error('car no program')); return; }
      const off = Number(cur.offsetTs) || 0; // 当前这一集已经播到的秒数
      const direct = cur.videos && cur.videos[0] && cur.videos[0].url;
      if (direct) {
        const save = picked => {
          CAR_CACHE.set(id, { url: picked, off, exp: Date.now() + 60000 });
          cb(null, picked, off);
        };
        // 先看有没有 4K 版（1080p），没有或探测失败再走 850/450
        const u4k = carPick4k(cur.title);
        if (u4k) {
          carProbe(u4k, ok => { ok ? save(u4k) : carPickBest(direct, save); });
          return;
        }
        carPickBest(direct, save);
        return;
      }
      const page = cur.videoHtml;
      if (!page) { cb(new Error('car no stream')); return; }
      if (page.startsWith('http://zgyj_vod/')) {
        zgyjVod(page, (e, u) => {
          if (e) { cb(e); return; }
          CAR_CACHE.set(id, { url: u, off, exp: Date.now() + 60000 });
          cb(null, u, off);
        });
        return;
      }
      carChain = carChain.catch(() => {}).then(() => edgeGrabM3u8(page));
      carChain.then(
        u => { CAR_CACHE.set(id, { url: u, off, exp: Date.now() + 60000 }); cb(null, u, off); },
        e => cb(e)
      );
    });
  });
  q.on('timeout', () => q.destroy(new Error('car resolve timeout')));
  q.on('error', cb);
}
function serveCar(u, res) {
  const id = (u.searchParams.get('tvId') || '').trim();
  if (!id) { res.writeHead(400, Object.assign({}, CORS)); res.end('car bad tvId'); return; }
  // 前端卡顿/续播重建时带 _fresh：绕过 60s 缓存取当前 offsetTs，避免回到旧 cut 起点重播已看过的片段
  if (u.searchParams.get('_fresh')) CAR_CACHE.delete(id);
  _carResolve(id, (e, m3u8, off) => {
    if (e || !m3u8) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('car resolve failed: ' + (e && e.message));
      return;
    }
    // cut=已播秒数：代理会丢掉前面的分片并从该位置开始播，避免每次都放片头。
    // 必须始终带 cut（哪怕 0）：/proxy 靠这个参数的存在给列表补 VOD+ENDLIST 标记，
    // 否则刚换集/offset≤3s 时列表原样透传，播放器会当成直播、缓冲耗尽后回跳到已看过的位置。
    const loc = proxyPath(m3u8) + '&cut=' + Math.floor(Math.max(off, 0));
    res.writeHead(302, Object.assign({}, CORS, { location: loc }));
    res.end();
  });
}

// CNTV 轮播的普通 450 线路只有 480×270；官方 H5 播放器可以解密同一 GUID 的 720p H5e 线路。
// 这里只提供最小播放页，解密、码率自适应和分片请求全部由 CNTV 官方播放器完成。
// 轮播进度通过裁剪子列表实现：播放器始终从头（0）播，列表起点即当前轮播分片。
// 直接 seek 到中段会让 H5e 加密流的解密/参考帧链断开 → 花屏。
// 在 CNTV 播放器脚本加载前劫持 fetch / XHR：把子列表 m3u8 改写到同源本地裁剪代理。
// 原始 m3u8 是 https，webRequest redirectURL 到 http 会被 Mixed Content 降级阻止，故在页面层改写（同源 http 不受限）。
const CNTV_HIJACK = "(function(){var R=/\\/asp\\/h5e\\/hls\\//,M=/\\.m3u8(\\?|$)/,A=/\\/main\\.m3u8/;function w(u){try{if(typeof u!=='string')return u;if(R.test(u)&&M.test(u)&&!A.test(u))return 'http://networktv.cctv.com:8321/cntv-hls?src='+encodeURIComponent(u)}catch(e){}return u}if(window.fetch){var f=window.fetch;window.fetch=function(i,n){try{var u=(typeof i==='string')?i:(i&&i.url);if(u){var x=w(u);if(x!==u)i=(typeof i==='string')?x:new Request(x,n||i)}}catch(e){}return f.apply(this,arguments)}}var o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){try{var x=w(u);if(x!==u)u=x}catch(e){}return o.apply(this,[m,u].concat([].slice.call(arguments,2)))}})();";
function cntvPlayerHtml(guid, offset) {
  return '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'html,body,#_video{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style></head>' +
    '<body><div id="_video"></div><script>' +
    'var guid=' + JSON.stringify(guid) + ',videoid="_video",wvideo="100%",hvideo="100%";' +
    'var isAutoPlay="true",isHttps="true",h5p2p=false,playerType="vod_h5",drm="true";' +
    'var ntvEnded=false;' +
    '</script>' +
    '<script>' + CNTV_HIJACK + '</script>' +
    '<script src="https://js.player.cntv.cn/creator/swfobject.js"></script>' +
    '<script src="https://js.player.cntv.cn/creator/vodplayer.js"></script>' +
    '<script>isVodDrmLegalDomainUrl=function(){return true;};</script>' +
    '<script src="https://p5.img.cntv.cn/photoAlbum/templet/common/DEPA1567070010882321/ptjszx_player.js"></script>' +
    // 列表已裁到当前分片，起播点固定为 0；进度由 /cntv-hls 决定
    '<script>var ntvCreateVodPlayer=createVodPlayer;createVodPlayer=function(p){p.start=0;return ntvCreateVodPlayer(p);};newplayer();setInterval(function(){var v=document.querySelector("video");' +
    'if(v&&v.ended&&!ntvEnded){ntvEnded=true;setTimeout(function(){location.reload();},1200);}' +
    '},700);</script></body></html>';
}
// 【已停用】CNTV 720p(h5e) DRM 线对非官方来源只放行约 50 秒（ct≈50s 必 MEDIA_ERR_DECODE），
// 轮播台已全部改走 /car（未加密 850/450 线）。此端点保留仅供排查，CH 里不再使用。
function serveCntv(u, res) {
  const id = (u.searchParams.get('tvId') || '').trim();
  if (!id) { res.writeHead(400, Object.assign({}, CORS)); res.end('cntv bad tvId'); return; }
  // 每次进入都取当前集与当前进度；一集播完刷新页面时也能直接接到下一集。
  CAR_CACHE.delete(id);
  _carResolve(id, (e, mediaUrl, off) => {
    const m = !e && mediaUrl && mediaUrl.match(/\/default\/([0-9a-f]{32})\//i);
    if (!m) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain; charset=utf-8' }));
      res.end('cntv resolve failed: ' + (e && e.message || 'not cntv'));
      return;
    }
    CNTV_OFFSETS.set(m[1], Math.floor(off || 0)); // 供 /cntv-hls 裁列表使用
    const body = cntvPlayerHtml(m[1], off);
    res.writeHead(200, Object.assign({}, CORS, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body)
    }));
    res.end(body);
  });
}

// 官方 720p 是分段加密的：播放器从中途起播时按字节对齐会错位，部分位置会一直花屏。
// 这里把列表裁成「从当前分片开头开始」，播放器就总是从完整分片解码，任意进度都干净。
const CNTV_OFFSETS = new Map();
function cntvFetchText(url, cb) {
  // 该 CDN 对桌面 Chrome UA 直接 403，普通 UA 才放行
  const rq = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 12000 }, r => {
    if (r.statusCode !== 200) { r.resume(); cb(new Error('http ' + r.statusCode)); return; }
    let d = ''; r.setEncoding('utf8');
    r.on('data', c => { d += c; });
    r.on('end', () => cb(null, d));
  });
  rq.on('timeout', () => rq.destroy(new Error('timeout')));
  rq.on('error', cb);
}
function cntvTrimPlaylist(text, baseUrl, off) {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
  const segs = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^#EXTINF/.test(lines[i])) { segs.push([lines[i], lines[i + 1].trim()]); i++; }
  }
  const idx = Math.floor(Math.max(0, off) / 10); // 分片固定 10 秒
  if (!segs.length || idx <= 0 || idx >= segs.length) return text;
  const out = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:10',
    '#EXT-X-MEDIA-SEQUENCE:' + idx, '#EXT-X-PLAYLIST-TYPE:VOD'];
  for (let i = idx; i < segs.length; i++) out.push(segs[i][0], new URL(segs[i][1], baseUrl).href);
  out.push('#EXT-X-ENDLIST', '');
  return out.join('\n');
}
function serveCntvHls(u, res) {
  let target = null, guid = '';
  try {
    const src = new URL(u.searchParams.get('src') || '');
    const m = src.pathname.match(/\/default\/([0-9a-f]{32})\/.*\.m3u8$/i);
    if (src.protocol === 'https:' && /\/asp\/h5e\/hls\//.test(src.pathname) && !/\/main\.m3u8$/.test(src.pathname) && m) {
      target = src.href; guid = m[1];
    }
  } catch (e) {}
  if (!target) {
    res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain; charset=utf-8' }));
    res.end('cntv hls bad src');
    return;
  }
  const off = CNTV_OFFSETS.get(guid) || 0;
  cntvFetchText(target, (e, text) => {
    if (e) { log('[cntv-hls] fetch err ' + e.message); res.writeHead(302, Object.assign({}, CORS, { location: target })); res.end(); return; }
    const body = cntvTrimPlaylist(text, target, off);
    res.writeHead(200, Object.assign({}, CORS, {
      'content-type': 'application/vnd.apple.mpegurl',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body)
    }));
    res.end(body);
  });
}

// ===== 云图山东频道通用解析（/yt?id=<tvId>）=====
// sourceLabels 里的 91kds 地址需要走官方「91专线」重写 + 签名，逻辑来自 APK 的 JS 插件 replay.js。
const YT_SRC_API = 'http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId=';
const KDS_CFG_API = 'http://tvnow-pic.xiaoyouzb.net/00000091host/1.json';
const KDS_SALT = 'ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
const YT_CACHE = new Map();
let KDS_CFG = null;
let KDS_CFG_AT = 0;
function _ytDec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8'); }
function _kdsCfg(cb) {
  if (KDS_CFG && Date.now() - KDS_CFG_AT < 600000) { cb(null, KDS_CFG); return; }
  http.get(KDS_CFG_API, { headers: { 'User-Agent': UA }, timeout: 8000 }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      try { KDS_CFG = JSON.parse(d); KDS_CFG_AT = Date.now(); cb(null, KDS_CFG); }
      catch (e) { cb(e); }
    });
  }).on('error', cb);
}
function _kdsBuild(cfg, origin, forceH) {
  // 云图的源地址尾巴会挂 @@Referer=...@User-Agent=...@@（这是给播放器的请求头，不是 URL 的一部分）。
  // 留着它会把下面取 id 和算签名一起带歪，专线直接回 sign error / playUrl error。
  const at = origin.indexOf('@@');
  if (at >= 0) origin = origin.slice(0, at);
  const H = String(cfg.host || '').replace(/^https?:\/+/, '').replace(/^\/+/, ''); // 裸主机：origin 自带 http:// 前缀
  const h1 = H + '/' + cfg.key1 + cfg.num1;
  const h2 = H + '/' + cfg.key2 + cfg.num2;
  const b7 = forceH === 2 ? h2 : h1;
  let lurl = origin.replace('&pwd=jsdecode', '');
  const id = origin.indexOf('&id=') !== -1 ? origin.substring(origin.indexOf('&id=') + 4).split('&')[0] : origin.substring(origin.indexOf('?id=') + 4).split('&')[0];
  for (const p of [['v.91kds.com/b7', b7], ['v.91kds.com/c7', h2], ['v.91kds.cn/b7', b7], ['v.91kds.cn/c7', h2], ['v.91kds.cn/live1', h1], ['v.91kds.cn/live2', h2], ['utuxx.91kds.cn/live1', h1], ['utuxx.91kds.cn/live2', h2]]) {
    lurl = lurl.split(p[0]).join(p[1]);
  }
  const nwtime = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update(id + cfg.app + KDS_SALT + cfg.version + cfg.mac + nwtime + cfg.ev).digest('hex');
  return lurl + '&app=' + cfg.app + '&version=' + cfg.version + '&mac=' + cfg.mac + '&nwtime=' + nwtime + '&sign=' + sign + '&ev=' + cfg.ev;
}
// 91专线偶发 302 不带 Location（并发/时间边界），必须探测确认后再交给 /proxy
// [fix 2026-12-23] timeout 与 error 各自回调会让重试链重复触发，导致 serveYtId 的 next() 二次 writeHead
// → ERR_HTTP_HEADERS_SENT 抛 uncaughtException（startup.log 2026-12-21 两次实锤）。
// 这里加"本条只结算一次"的闸门：成功 / 失败 / 进入重试 三者互斥。
function _ytProbe(u, tries, cb) {
  let settled = false;
  const fin = (e, ok) => { if (settled) return; settled = true; cb(e, ok); };
  const retry = (why) => {
    if (settled) return;
    settled = true;
    if (tries > 1) setTimeout(() => _ytProbe(u, tries - 1, cb), 300);
    else cb(new Error('probe ' + why));
  };
  let rq;
  try {
    rq = http.get(u, { headers: { 'User-Agent': UA }, timeout: 7000 }, r => {
      const code = r.statusCode;
      r.resume();
      if (code === 200 || (code >= 300 && code < 400)) { fin(null, true); return; }
      retry(code);
    });
  } catch (e) { fin(e); return; }
  rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} retry('timeout'); });
  rq.on('error', () => retry('error'));
}
// 频道名 → tvId：云图 PC/App 的频道搜索接口（和山东地市台 /xha?n=<频道名> 一个套路，
// 这样 CH 里可以写台名而不是记一串会变动的数字 id）
const YT_ID_API = 'http://nowtv-new.xiaoyouzb.net/channel/get_channel_id_by_name?name=';
const YT_NAME_CACHE = new Map();
function _ytIdByName(name, cb) {
  const hit = YT_NAME_CACHE.get(name);
  if (hit && hit.exp > Date.now()) { cb(null, hit.id); return; }
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  http.get(YT_ID_API + encodeURIComponent(name) + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign,
    { headers: { 'User-Agent': UA }, timeout: 8000 }, r => {
      let d = ''; r.on('data', c => d += c);
      r.on('end', () => {
        let id = null;
        try { id = JSON.parse(d).data; } catch (e) {}
        if (!id) { cb(new Error('name ' + name + ' not found')); return; }
        YT_NAME_CACHE.set(name, { id: String(id), exp: Date.now() + 600000 });
        cb(null, String(id));
      });
    }).on('error', cb);
}
function serveYt(u, res) {
  const id = (u.searchParams.get('id') || '').trim();
  const name = (u.searchParams.get('n') || '').trim();
  if (id) { serveYtId(id, u, res); return; }
  if (!name) {
    res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('yt bad id');
    return;
  }
  _ytIdByName(name, (e, vid) => {
    if (e || !vid) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('yt name failed: ' + (e && e.message));
      return;
    }
    serveYtId(vid, u, res);
  });
}
function serveYtId(id, u, res) {
  const forceH = u.searchParams.get('h') === '2' ? 2 : 1;

  _ytSources(id, (e, list) => {
    if (e || !list) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('yt source failed: ' + (e && e.message));
      return;
    }
    _kdsCfg((e2, cfg) => {
      const cands = [];
      for (const s of list) {
        if (/pwd=jsdecode|91kds/.test(s)) { if (cfg && cfg.host) cands.push(_kdsBuild(cfg, s, forceH)); }
        else if (/^https?:\/\//.test(s)) cands.push(s);
      }
      if (!cands.length) {
        res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
        res.end('yt no playable source for ' + id);
        return;
      }
      let k = 0, sent = false;
      const next = () => {
        if (sent) return;
        if (k >= cands.length) {
          res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
          res.end('yt probe failed for ' + id);
          return;
        }
        const play = cands[k++];
        if (/\.flv(\?|$)/i.test(play)) {
          console.log('[yt] ' + id + ' -> tr ' + play.slice(0, 90));
          sent = true;
          res.writeHead(302, Object.assign({}, CORS, { location: '/tr?u=' + encodeURIComponent(play) }));
          res.end();
          return;
        }
        _ytProbe(play, 3, (err) => {
          if (sent) return;
          if (err) { next(); return; }
          console.log('[yt] ' + id + ' -> ' + play.slice(0, 90));
          sent = true;
          res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(play) }));
          res.end();
        });
      };
      next();
    });
  });
}
// ===== 大象网（河南广播电视台）「看电视」H5 直播接口（/hntv?n=<频道名>）=====
// 页面：https://static.hntv.tv/kds/ ，接口：https://pubmod.hntv.tv/program/getAuth/live/class/program/11/
// 必须带 sign / timestamp 两个请求头：sign = sha256('6ca114a836ac7d73' + unix秒)，否则 {"code":-2,"msg":"sign签名校验失败"}。
// 返回 13 路省级频道；streams[0] 是 hndt 自家 CDN 的 tokenhash 地址（实测一律 403），
// video_streams[0] 是腾讯云转码流（wsSecret/wsTime，约 4 小时过期，1080p H.264 + AAC，实测可播）。
const HNTV_API = 'https://pubmod.hntv.tv/program/getAuth/live/class/program/11/';
const HNTV_SIGN_KEY = '6ca114a836ac7d73';
let HNTV_LIST = null;
let HNTV_AT = 0;
let HNTV_WAIT = null;
function _hntvFetch(cb) {
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('sha256').update(HNTV_SIGN_KEY + ts).digest('hex');
  const req = https.get(HNTV_API, {
    headers: { 'user-agent': UA, sign, timestamp: String(ts), referer: 'https://static.hntv.tv/kds/' },
    timeout: 9000, agent: httpsAgent,
  }, (r) => {
    let d = ''; r.on('data', (c) => d += c);
    r.on('end', () => {
      let list = null;
      try { list = JSON.parse(d); } catch (e) {}
      if (!Array.isArray(list) || !list.length) { cb(new Error('hntv api ' + r.statusCode + ' ' + d.slice(0, 80))); return; }
      HNTV_LIST = list; HNTV_AT = Date.now();
      cb(null, list);
    });
  });
  req.on('timeout', () => req.destroy(new Error('hntv api timeout')));
  req.on('error', cb);
}
function _hntvList(cb) {
  if (HNTV_LIST && Date.now() - HNTV_AT < 1200000) { cb(null, HNTV_LIST); return; }
  if (HNTV_WAIT) { HNTV_WAIT.push(cb); return; }
  HNTV_WAIT = [cb];
  _hntvFetch((e, list) => {
    const q = HNTV_WAIT || []; HNTV_WAIT = null;
    q.forEach((f) => f(e, list));
  });
}
function serveHntv(u, res) {
  const name = (u.searchParams.get('n') || '').trim();
  const cid = (u.searchParams.get('c') || '').trim();
  _hntvList((e, list) => {
    if (e || !list) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv list failed: ' + (e && e.message));
      return;
    }
    let c = cid ? list.find((x) => String(x.cid) === cid) : null;
    if (!c && name) c = list.find((x) => x.name === name) || list.find((x) => x.name.indexOf(name) !== -1);
    if (!c) {
      res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv not found: ' + (name || cid));
      return;
    }
    const play = (c.video_streams || [])[0] || (c.streams || [])[0];
    if (!play) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('hntv no stream: ' + c.name);
      return;
    }
    console.log('[hntv] ' + c.name + ' -> ' + play.slice(0, 100));
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(play) }));
    res.end();
  });
}
// ===== 吉祥新闻（吉林广播电视台）看电视：腾讯云签名约 4 小时过期，每次从官网现取 =====
const JLTV_PAGE = 'https://www.jlntv.cn/tv?id=104';
const JLTV_CHANNELS = {
  '1532': { name: '吉林都市', hash: '7e8474e6daea44ccaa5aa2300191439e' },
  '1534': { name: '吉林生活', hash: '0a76740c72b74fabae611845aa21e06a' },
  '1535': { name: '吉林影视', hash: '906341e6f19b4c4bacdc89941eb85d12' },
  '1536': { name: '吉林乡村', hash: '3ffc4824dce54b92be185555923ce382' },
  '1538': { name: '吉林综艺文化', hash: 'b3925adaf01e41f287f482f0aea3d233' },
};
let JLTV_STREAMS = null;
let JLTV_AT = 0;
let JLTV_WAIT = null;
function _jltvFetch(cb) {
  getWithRedirects(JLTV_PAGE, 15000).then(({ res: r }) => {
    if (r.statusCode !== 200) { r.resume(); cb(new Error('jltv page ' + r.statusCode)); return; }
    let d = ''; r.setEncoding('utf8');
    r.on('data', c => { if (d.length < 2500000) d += c; });
    r.on('end', () => {
      const streams = {};
      for (const id of Object.keys(JLTV_CHANNELS)) {
        const hash = JLTV_CHANNELS[id].hash;
        const re = new RegExp('https?:\\\\u002F\\\\u002Fhls\\.avap\\.jilintv\\.cn[^"\\s]*' + hash + '[^"\\s]*');
        const m = d.match(re);
        if (m) streams[id] = m[0].replace(/\\u002F/g, '/');
      }
      if (!Object.keys(streams).length) { cb(new Error('jltv no stream')); return; }
      JLTV_STREAMS = streams; JLTV_AT = Date.now();
      cb(null, streams);
    });
  }).catch(cb);
}
function _jltvList(cb) {
  if (JLTV_STREAMS && Date.now() - JLTV_AT < 600000) { cb(null, JLTV_STREAMS); return; }
  if (JLTV_WAIT) { JLTV_WAIT.push(cb); return; }
  JLTV_WAIT = [cb];
  _jltvFetch((e, streams) => {
    const q = JLTV_WAIT || []; JLTV_WAIT = null;
    q.forEach(f => f(e, streams));
  });
}
function serveJltv(u, res) {
  const id = u.searchParams.get('id') || '';
  const channel = JLTV_CHANNELS[id];
  if (!channel) { res.writeHead(404, Object.assign({}, CORS)); res.end('jltv unknown id'); return; }
  _jltvList((e, streams) => {
    const play = streams && streams[id];
    if (e || !play) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('jltv stream failed: ' + (e ? e.message : channel.name));
      return;
    }
    console.log('[jltv] ' + channel.name + ' -> ' + play.slice(0, 100));
    res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(play) }));
    res.end();
  });
}
// ===== 91kds 专线频道（/kds?f=<文件名>&id=<频道id>）=====
// 云图给部分频道的源是 http://v.91kds.com/b7/xxx.m3u8?id=xxx&pwd=jsdecode：真实主机与签名由
// 配置接口下发（见 _kdsCfg）。这里按「文件名 + 频道 id」现签一条会话流，用于云图里没有 tvId、
// 但专线上确实有信号的频道（例如湖南教育台 jsbv1/hnjy）。
function serveKds(u, res) {
  let f = (u.searchParams.get('f') || '').trim().replace(/^\/+/, '');
  const id = (u.searchParams.get('id') || '').trim();
  const forceH = u.searchParams.get('h') === '2' ? 2 : 1;
  if (!f || !id) {
    res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('kds bad args');
    return;
  }
  if (!/\.m3u8$/i.test(f)) f += '.m3u8';
  _kdsCfg((e, cfg) => {
    if (e || !cfg || !cfg.host) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('kds cfg failed');
      return;
    }
    const play = _kdsBuild(cfg, 'http://v.91kds.com/b7/' + f + '?id=' + encodeURIComponent(id) + '&pwd=jsdecode', forceH);
    _ytProbe(play, 3, (err) => {
      if (err) {
        res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
        res.end('kds probe failed ' + id);
        return;
      }
      console.log('[kds] ' + id + ' -> ' + play.slice(0, 90));
      res.writeHead(302, Object.assign({}, CORS, { location: proxyPath(play) }));
      res.end();
    });
  });
}
function _ytSources(id, cb) {
  const hit = YT_CACHE.get(id);
  if (hit && hit.exp > Date.now()) { cb(null, hit.list); return; }
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  http.get(YT_SRC_API + id + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign, { headers: { 'User-Agent': UA }, timeout: 8000 }, r => {
    let d = ''; r.on('data', c => d += c);
    r.on('end', () => {
      let list = [];
      try { const j = JSON.parse(d); const o = JSON.parse(_ytDec(j.data)); list = (o.sourceLabels || []).map(x => x.source).filter(Boolean); } catch (e) {}
      if (!list.length) { cb(new Error('yt ' + id + ' no source')); return; }
      YT_CACHE.set(id, { list, exp: Date.now() + 60000 });
      cb(null, list);
    });
  }).on('error', cb);
}
function serveRz(u, res) {
  const c = (u.searchParams.get('c') || '').toLowerCase();
  rzFetchList((e, j) => {
    if (e || !j) { res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('rz error'); return; }
    let hit = null;
    const re = new RegExp('/' + c + '/(playlist|live)\\.m3u8');
    for (const x of j) {
      const s = (x.channel_stream && x.channel_stream[0] && x.channel_stream[0].m3u8) || '';
      if (x.audio_only === 1 || x.audio_only === '1' || x.audio_only === true) continue;
      if (re.test(s)) { hit = s; break; }
    }
    if (!hit) { res.writeHead(404, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('no channel ' + c); return; }
    console.log('[rz] ' + c + ' -> ' + hit.slice(0, 72));
    res.writeHead(302, Object.assign({}, CORS, { location: hit }));
    res.end();
  });
}

// ---- 咪咕直播(miguhd://)解析：算法来自 APK 服务端下发的 encrypt_other_live.js ----
const MIGU_APPV = '2600034600';
function miguDdCalcu(puData, pid) {
  const keys = 'cdabyzwxkl';
  const out = [];
  const half = Math.floor(puData.length / 2);
  const d = new Date();
  const ds = '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  for (let i = 0; i < half; i++) {
    out.push(puData[puData.length - i - 1]);
    out.push(puData[i]);
    if (i === 1) out.push('v');
    else if (i === 2) out.push(keys[parseInt(ds[2], 10)]);
    else if (i === 3) out.push(keys[pid[6]]);
    else if (i === 4) out.push('a');
  }
  return out.join('');
}
// 咪咕 playurl 的终端标识：实测同一 pid 下 android 组合被服务端 401（提示「请更新至最新版本」），
// web/tv/iphone 组合可正常下发地址（家里网络复测同样如此，与出口 IP 无关）。
// 因此按 web 优先、android 回落处理，避免整批 pid 被误判为过期。
function miguResolveBy(pid, term) {
  return new Promise((resolve, reject) => {
    const ts = String(Date.now());
    const appVersionID = MIGU_APPV + '-99000-201600010010028';
    const clientId = crypto.createHash('md5').update(String(Date.now())).digest('hex');
    const inner = crypto.createHash('md5').update(ts + pid + MIGU_APPV.substring(0, 8)).digest('hex');
    const salt = ('000000' + Math.floor(Math.random() * 1000000)).slice(-6) + '25';
    const suffix = '2cac4f2c6c3346a5b34e085725ef7e33migu' + salt.substring(0, 4);
    const sign = crypto.createHash('md5').update(inner + suffix).digest('hex');
    const api = 'https://play.miguvideo.com/playurl/v1/play/playurl?sign=' + sign + '&rateType=3&contId=' + pid + '&timestamp=' + ts + '&salt=' + salt + '&flvEnable=false&super4k=false';
    const headers = {
      'AppVersion': MIGU_APPV,
      'TerminalId': term,
      'X-UP-CLIENT-CHANNEL-ID': appVersionID,
      'ClientId': clientId,
      'appCode': 'miguvideo_default_' + term,
      'User-Agent': term === 'android' ? 'okhttp/3.12.0' : UA,
      'accept': '*/*',
    };
    const rq = https.get(api, { headers, timeout: 12000, agent: httpsAgent }, (up) => {
      let d = '';
      up.on('data', (c) => d += c);
      up.on('end', () => {
        try {
          const j = JSON.parse(d);
          const url = j.body && j.body.urlInfo && j.body.urlInfo.url;
          if (!url) return reject(new Error('migu no url term=' + term + ' code=' + (j.code || '') + ' ' + (j.message || '')));
          const puData = (url.split('&puData=')[1] || '').split('&')[0];
          resolve(url + '&ddCalcu=' + miguDdCalcu(puData, pid) + '&sv=10004&ct=android');
        } catch (e) { reject(e); }
      });
    });
    rq.on('timeout', () => { rq.destroy(); reject(new Error('migu api timeout')); });
    rq.on('error', reject);
  });
}
function resolveMiguUrl(pid) {
  return miguResolveBy(pid, 'web').catch((e1) =>
    miguResolveBy(pid, 'android').catch((e2) => { throw new Error(e1.message + ' | ' + e2.message); })
  );
}
// 咪咕 CDN 响应不符合 Node HTTP 解析器，用系统 curl 取播放列表
function curlPlaylist(url) {
  return new Promise((resolve, reject) => {
    execFile('curl.exe', ['-sL', '--http1.1', '--max-time', '20', '-w', '\n__FINAL__%{url_effective}', url], { maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      if (err) return reject(err);
      const i = stdout.lastIndexOf('\n__FINAL__');
      if (i < 0) return reject(new Error('curl no final url'));
      resolve({ text: stdout.slice(0, i).replace(/\r/g, ''), finalUrl: stdout.slice(i + 10).trim() });
    });
  });
}
function serveMigu(u, res) {
  const pid = u.searchParams.get('pid');
  if (!pid || !/^\d+$/.test(pid)) { res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' })); res.end('bad pid'); return; }
  resolveMiguUrl(pid).then((realUrl) => {
    console.log('[migu] ' + pid + ' -> ' + realUrl.slice(0, 110));
    return curlPlaylist(realUrl).then(({ text, finalUrl }) => {
      prefetchSegments(text, finalUrl);
      const body = rewritePlaylist(text, finalUrl, realUrl);
      res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'application/vnd.apple.mpegurl', 'content-length': Buffer.byteLength(body) }));
      res.end(body);
    });
  }).catch((e) => {
    console.log('[migu] fail ' + pid + ' ' + e.message);
    res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('migu error: ' + e.message);
  });
}

// 央视频（yangshipin）卫视：不要试图抓它的 m3u8 交给本地 hls.js。
// 实测结论（2026-12-19）：接口 encrypt=2，分片的 TS 包/PES/音频都正常，但视频 H.264 的 slice 载荷是加扰的
// （ffmpeg 解同一片每帧报 concealing DC/AC/MV，出来的 I 帧是灰色空图）；解扰只在它自家播放器里做，
// 而且播放器依赖可写的存储目录（quota DB）才能拿到解扰所需数据。存储不可写时它照样把未解扰的帧塞进 MSE，
// 表现就是彩色噪点/纯绿花屏。
// 所以央视频没有「代理层解密」可用（和青岛的 ARCVIDEO-PROTECTED 不同），只能内嵌它的官方页面播放。

function serveProxy(req, res) {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/migu') { serveMigu(u, res); return; }
  if (u.pathname === '/probe') { serveProbe(u, res); return; }
  if (u.pathname === '/rz') { serveRz(u, res); return; }
  if (u.pathname === '/sz') { serveSz(u, res); return; }
  if (u.pathname === '/cctv') { serveCctv(u, res); return; }
  if (u.pathname === '/xha') { serveXha(u, res); return; }
  if (u.pathname === '/iqilu') { serveIqilu(u, res); return; }
  if (u.pathname === '/hn') { serveHn(u, res); return; }
  if (u.pathname === '/car') { serveCar(u, res); return; }
  if (u.pathname === '/cntv') { serveCntv(u, res); return; }
  if (u.pathname === '/cntv-hls') { serveCntvHls(u, res); return; }
  if (u.pathname === '/yt') { serveYt(u, res); return; }
  if (u.pathname === '/kds') { serveKds(u, res); return; }
  if (u.pathname === '/hntv') { serveHntv(u, res); return; }
  if (u.pathname === '/jltv') { serveJltv(u, res); return; }
  const target = u.searchParams.get('u');
  const cut = parseFloat(u.searchParams.get('cut') || '0') || 0; // 轮播台从当前直播位置开始
  const hasCut = u.searchParams.has('cut'); // 带 cut 即轮播：列表强制按 VOD（VOD 标记+ENDLIST）输出
  if (!target || !(target.startsWith('http://') || target.startsWith('https://'))) {
    res.writeHead(400, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
    res.end('bad url');
    return;
  }
  const cachedSeg = segCacheGet(target);
  if (cachedSeg) {
    res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'video/mp2t', 'content-length': cachedSeg.length }));
    res.end(cachedSeg);
    return;
  }
  // 预取泵正在拉同一分片 → 复用这次下载，避免重复占上游带宽（低带宽源关键）
  if (!/\.m3u8(\?|$)/i.test(target) && !isQtv(target) && !isSqLive(target)) {
    const inflight = SEG_INFLIGHT.get(target);
    if (inflight) {
      inflight.then((buf) => {
        res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'video/mp2t', 'content-length': buf.length }));
        res.end(buf);
      }).catch((e) => {
        res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
        res.end('seg error: ' + (e && e.message));
      });
      return;
    }
  }
  if (isQtv(target) && !/\.m3u8(\?|$)/i.test(target)) {
    qtvSegFetch(target).then((buf) => {
      res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'video/mp2t', 'content-length': buf.length }));
      res.end(buf);
    }).catch((e) => {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('qtv seg error: ' + (e && e.message));
    });
    return;
  }
  if (/\.m3u8(\?|$)/i.test(target) || isSqLive(target)) {
    // lf=1：ffmpeg 输入。不走播放列表缓存、不预取，只给最新 2 片，避免从过期分片起播
    const isLavf = u.searchParams.get('lf') === '1';
    const plP = isLavf ? fetchPlaylistText(target, 2, 9000, 0) : getPlaylistCached(target, cut > 0 ? 1048576 : 0);
    plP.then(({ text, finalUrl }) => {
      console.log('[play] finalUrl=' + finalUrl + ' target=' + target + (isLavf ? ' (lf)' : ''));
      if (!isLavf) prefetchSegments(text, finalUrl, cut);
      const body = rewritePlaylist(isLavf ? trimLatestSegments(text, 2) : text, finalUrl, target, cut, isLavf, hasCut);
      res.writeHead(200, Object.assign({}, CORS, {
        'content-type': 'application/vnd.apple.mpegurl',
        'content-length': Buffer.byteLength(body),
      }));
      res.end(body);
    }).catch((e) => {
      // 上游明确 4xx（403 auth_key 过期 / 404 已下线 / 410 已删除）原样透传：
      // 播放端据此立即判这路源失效并换源。一律回 502 会被当成「临时故障」，
      // 白等一整圈 hls 退避 + 本地转码，用户看到的就是一直转圈。
      const mm = /HTTP (\d{3})/.exec(String((e && e.message) || ''));
      const code = mm && +mm[1] >= 400 && +mm[1] < 500 ? +mm[1] : 502;
      res.writeHead(code, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      // 归因分层：源侧 4xx（拿到了 HTTP 响应）= 源失效；ECONNRESET/超时/EAI_AGAIN（没拿到响应）= 链路侧拦截。
      // 公司/校园网关会按域名直接 RST（app.litenews.cn、v.91kds.com、stream3.hndt.com 实测），
      // 这类失败打 net-block? 前缀，便于日志与调试脚本区分，不要据此判源死。
      const em = String((e && e.message) || '');
      const netBlocked = !mm && /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up|socket disconnected|Client network socket|TLS|EPIPE/i.test(em);
      if (netBlocked) console.log('[proxy][net-block?] ' + em.slice(0, 80) + '  <- ' + String(target).slice(0, 110));
      res.end((netBlocked ? 'net-block? ' : '') + 'playlist unavailable: ' + em);
    });
    return;
  }
  // 普通分片：走分段并发下载（突破源站单连接限速），并复用缓存/预取结果
  if (/\.(ts|m4s|mp4|aac)(\?|$)/i.test(target) || /segment/i.test(target)) {
    segFetch(target, false, u.searchParams.get('lf') === '1' ? MULTI_LANES : 12).then((buf) => {
      res.writeHead(200, Object.assign({}, CORS, { 'content-type': 'video/mp2t', 'content-length': buf.length }));
      res.end(buf);
    }).catch((e) => {
      if (!res.headersSent) {
        res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
        res.end('seg error: ' + (e && e.message));
      } else res.end();
    });
    return;
  }
  const timeoutMs = Math.min(60000, Math.max(3000, parseInt(u.searchParams.get('t') || '12000', 10) || 12000));
  getWithRedirects(target, timeoutMs).then(({ res: up, url: finalUrl }) => {
    if (up.statusCode !== 200) {
      up.resume();
      res.writeHead(up.statusCode, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('upstream HTTP ' + up.statusCode);
      return;
    }
    let head = Buffer.alloc(0);
    let settled = false;
    let ended = false;
    const finishPlaylist = (full) => {
      const text = full.toString('utf-8');
      prefetchSegments(text, finalUrl, cut);
      const body = rewritePlaylist(text, finalUrl, target, cut, false, hasCut);
      res.writeHead(200, Object.assign({}, CORS, {
        'content-type': 'application/vnd.apple.mpegurl',
        'content-length': Buffer.byteLength(body),
      }));
      res.end(body);
    };
    let idleTimer = null;
    const settle = (flush) => {
      if (settled) return;
      settled = true;
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
      if (isHls(head)) {
        if (ended || flush) {
          // 灏忔枃浠讹細鏁翠釜鎾斁鍒楄〃宸插湪 head 閲岋紝鐩存帴澶勭悊
          finishPlaylist(head);
        } else {
          // 澶ф枃浠讹細宸叉寜 8KB 鎻愬墠鍒ゅ畾锛岀户缁敹闆嗗墿浣欓儴鍒?
          const rest = [];
          up.on('data', (c) => rest.push(c));
          up.on('end', () => finishPlaylist(Buffer.concat([head, Buffer.concat(rest)])));
          up.on('error', () => res.end());
        }
      } else {
        const headers = Object.assign({}, CORS);
        if (up.headers['content-type']) headers['content-type'] = up.headers['content-type'];
        res.writeHead(200, headers);
        if (head.length) res.write(head);
        up.on('data', (c) => { if (!res.write(c)) up.pause(); });
        res.on('drain', () => up.resume());
        up.on('end', () => res.end());
        up.on('error', () => res.end());
        res.on('close', () => up.destroy());
      }
    };
    up.on('data', (c) => {
      head = Buffer.concat([head, c]);
      if (head.length >= 8192) { settle(); return; }
      // 播放列表往往是长连接/分块传输，不能干等 upstream end；识别出 m3u8 后 250ms 静默即视为收齐
      if (head.length > 7 && isHls(head)) {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => settle(true), 250);
      }
    });
    up.on('end', () => { ended = true; settle(); });
    up.on('error', (e) => {
      console.error('[proxy] upstream error:', e.message, target.slice(0, 80));
      if (!res.headersSent) {
        res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
        res.end('502 ' + e.message);
      } else { res.end(); }
    });
  }).catch((e) => {
    console.error('[proxy] request error:', e.message, target.slice(0, 80));
    if (!res.headersSent) {
      res.writeHead(502, Object.assign({}, CORS, { 'content-type': 'text/plain' }));
      res.end('502 ' + e.message);
    }
  });
}

// ---- 鍚姩 ----
// ---- 网络基线自检：识别「网关按域名拦截」，避免把链路问题当成源失效 ----
// 公司/校园网关会按 SNI 对个别域名直接 RST（实测 app.litenews.cn、v.91kds.com、stream3.hndt.com），
// 表现为 ECONNRESET / TLS 超时而非 HTTP 403，排查时极易把好源判成死源。
// v.91kds.com 不进清单：云主机实测同样不可达（code=000），属域名侧失效，不代表网关拦截，留在清单里会天天误报
const NET_BASELINE_HOSTS = ['www.baidu.com', 'app.litenews.cn', 'alivealone302.litenews.cn', 'tstreamlive302.iqilu.com', 'stream3.hndt.com'];
function tlsHandshake(host) {
  return new Promise((resolve) => {
    const s = require('tls').connect({ host: host, port: 443, servername: host, timeout: 6000, rejectUnauthorized: false });
    let settled = false;
    const done = (v) => { if (settled) return; settled = true; try { s.destroy(); } catch (e) {} resolve(v); };
    s.on('secureConnect', () => done('ok'));
    s.on('error', (e) => done(e.code || 'ERR'));
    s.on('timeout', () => done('TIMEOUT'));
  });
}
async function netSelfCheck() {
  const rs = await Promise.all(NET_BASELINE_HOSTS.map(async (h) => ({ h: h, r: await tlsHandshake(h) })));
  const blocked = rs.filter((x) => x.r !== 'ok').map((x) => x.h + '(' + x.r + ')');
  if (blocked.length === rs.length) { log('[net] 网络不可用：基线域名全部不通'); return; }
  if (blocked.length) log('[net] 警告 当前网络疑似按域名拦截 -> ' + blocked.join(', ') + ' ；这些域名下的频道会失败，属链路问题，不是源失效');
  else log('[net] 基线自检正常（' + rs.length + ' 个域名全部可达）');
}

function startProxy() {
  return new Promise((resolve, reject) => {
    function handleRequest(req,res){
  // [fix 2026-12-23] 统一守卫：任何 handler 二次 writeHead、或对已断开连接写数据，
  // 只记日志、不再抛 ERR_HTTP_HEADERS_SENT（该异常会冒到 uncaughtException，导致请求无响应）。
  if (!res.__guarded) {
    res.__guarded = true;
    const _wh = res.writeHead.bind(res);
    res.writeHead = function () {
      if (res.headersSent) { log("[http] 忽略二次 writeHead " + (req.url || "")); return res; }
      try { return _wh.apply(res, arguments); } catch (e) { log("[http] writeHead 失败 " + (e && e.message) + " " + (req.url || "")); return res; }
    };
    const _end = res.end.bind(res);
    res.end = function () {
      try { return _end.apply(res, arguments); } catch (e) { log("[http] end 失败 " + (e && e.message) + " " + (req.url || "")); return res; }
    };
    res.on("error", function (e) { log("[http] res error " + (e && e.message) + " " + (req.url || "")); });
  }
      if(req.url&&req.url.indexOf("/tr")===0)return serveTr(req,res);
      // 频道增量补丁：打包后 asar 只读，界面启动时从这里合并
      if(req.url&&req.url.indexOf("/channels")===0){
        let body;
        try{body=fs.readFileSync(channelSync.patchFile(),"utf8");}catch(e){body='{"added":[],"removed":[],"relabel":[]}';}
        res.writeHead(200,Object.assign({},CORS,{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}));
        res.end(body);return;
      }
      // 播放中的心跳：后台同步看到就推迟，避免抢带宽
      if(req.url&&req.url.indexOf("/sync-busy")===0){
        channelSync.markBusy();
        res.writeHead(200,Object.assign({},CORS,{"content-type":"application/json","cache-control":"no-store"}));
        res.end('{"busy":true}');return;
      }
      serveProxy(req,res);
    }
const server = http.createServer(handleRequest);
    server.on("clientError", function (err, socket) {
      // [fix 2026-12-23] 客户端半开/畸形请求不该影响进程
      try { if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); } catch (e) {}
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => {
      console.log('[proxy] listening on http://127.0.0.1:' + PORT);
  setTimeout(() => { netSelfCheck().catch(() => {}); }, 4000);
      resolve(server);
    });
  });
}


// 启动日志：打包后 __dirname 在 asar 内只读，改写到用户数据目录，确保崩溃信息可查
function logPath() {
  try {
    const dir = (process.env.LOCALAPPDATA || process.env.APPDATA || os.tmpdir());
    const d = path.join(dir, 'NetworkTV');
    try { fs.mkdirSync(d, { recursive: true }); } catch (e) {}
    return path.join(d, 'startup.log');
  } catch (e) { return path.join(os.tmpdir(), 'networktv.log'); }
}
const LOG = logPath();
function log(msg) {
  try { fs.appendFileSync(LOG, '[' + new Date().toISOString() + '] ' + msg + '\n'); } catch (e) {}
  console.log(msg);
}
process.on('uncaughtException', (e) => { log('[FATAL] uncaughtException: ' + (e && e.stack ? e.stack : e)); });
process.on('unhandledRejection', (e) => { log('[FATAL] unhandledRejection: ' + (e && e.stack ? e.stack : e)); });

// ---- 频道自更新（每月后台同步，补丁写在可写目录，界面启动时合并）----
const channelSync = require('./channel_sync');
channelSync.init({ dataDir: path.dirname(LOG), ffmpeg: ffmpegPath(), log: log });

const isElectron = typeof process.versions !== 'undefined' && !!process.versions.electron;

// ---- 单实例锁：必须在启动代理之前拿到 ----
// 否则双击两次会起两套 6 个进程，第二个还要先抢 8321 再退出，期间窗口可能已经画出来。
let singleInstance = true;
if (isElectron) {
  const appEarly = require('electron').app;
  singleInstance = appEarly.requestSingleInstanceLock();
  if (!singleInstance) {
    log('[app] 已有实例在运行 → 本次启动退出（不启动代理/窗口）');
    appEarly.quit();
  }
}

// 代理在顶层立即启动（不依赖 GUI 就绪），端口占用时不阻塞应用
if (singleInstance) startProxy().then(() => {
  log('[proxy] listening on http://127.0.0.1:' + PORT);
}).catch((e) => {
  log('[proxy] 启动失败: ' + e.message);
  if (e && e.code === 'EADDRINUSE') {
    // 端口被另一个 NetworkTV 实例占用：本实例没有代理能力，任何频道都会黑屏，
    // 与其留下一个"窗口正常但一律黑屏"的进程，不如直接退出，让用户关掉旧实例。
    log('[proxy] 8321 被占用（疑似已有实例在跑）→ 本实例退出');
    if (isElectron) {
      setImmediate(() => { try { require('electron').app.quit(); } catch (x) { process.exit(0); } });
    } else { process.exit(1); }
  }
});

if (isElectron && singleInstance) {
  // Electron 主进程：启动窗口
  const { app, BrowserWindow, ipcMain } = require('electron');
  // 仅把独立子域指向本地 CNTV 播放页；tv.cctv.com 仍用于现有央视直播页。
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP networktv.cctv.com 127.0.0.1');
  // CNTV 官方 H5 播放器在当前页面域名下拼接少量相对资源，统一改回官方资源域名。
  const cntvWiredSessions = new Set();
  function wireCntvSession(ses) {
    if (!ses || cntvWiredSessions.has(ses)) return;
    cntvWiredSessions.add(ses);
    ses.webRequest.onBeforeRequest({ urls: ['*://networktv.cctv.com/h5vod/*', '*://*/asp/h5e/hls/*/*.m3u8*', '*://*/asp/h5e/hls/*'] }, (details, callback) => {


      if (details.url.indexOf('networktv.cctv.com/h5vod/') >= 0) {
        callback({ redirectURL: details.url.replace('networktv.cctv.com', 'player.cntv.cn') });
        return;
      }
      // 子列表由页面层 CNTV_HIJACK 转发到 /cntv-hls 裁剪（同源 http，避开 Mixed Content）；这里全部放行。
      callback({});
    });
  }
  app.on('web-contents-created', (event, contents) => wireCntvSession(contents.session));
  // ---- 基础 GPU 加速（通用配置，不绑特定硬件）----
  app.commandLine.appendSwitch('enable-gpu');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('use-angle', 'd3d11');
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  let win = null;
  // 单实例锁的配套：重复启动时把已有窗口叫到前台，而不是静默失败
  app.on('second-instance', () => {
    if (!win) return;
    try { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } catch (e) {}
  });
  // 系统级全屏（真正占满显示器，而非只撑满 Electron 窗口）
  ipcMain.on('fs-toggle', () => { if (win) { win.setFullScreen(!win.isFullScreen()); win.webContents.send('fs-state', !!win.isFullScreen()); } });
  ipcMain.on('fs-exit', () => { if (win && win.isFullScreen()) { win.setFullScreen(false); win.webContents.send('fs-state', false); } });
  ipcMain.on('fs-query', () => { if (win) win.webContents.send('fs-state', !!win.isFullScreen()); });
  function createWindow() {
    log('[app] creating window');
    win = new BrowserWindow({
      width: 1280, height: 800, minWidth: 900, minHeight: 560,
      backgroundColor: '#05070d', autoHideMenuBar: true, title: 'NetworkTV',
      webPreferences: {
        contextIsolation: false,
        nodeIntegration: true,
        webSecurity: false, // file:// 页面请求 127.0.0.1 代理不被拦
        webviewTag: true, // 央视官方 DRM 播放页用 <webview> 内嵌
      },
    });
    wireCntvSession(win.webContents.session);
    // 允许无用户手势自动播放
    win.webContents.session.setPermissionRequestHandler((wc, permission, cb) => {
      cb(permission === 'media' || permission === 'mediaKeySystem');
    });
    // 前台可见性广播：窗口最小化/隐藏时 Chromium 会停止出帧，"没有新解码帧"是正常现象。
    // 页面侧据此暂停黑屏判定，否则最小化期间会被误判成"源黑屏"并反复重建链路。
    let _vis = null;
    const pushVisible = () => {
      const v = !!(win && win.isVisible() && !win.isMinimized());
      if (v === _vis) return;
      _vis = v;
      log('[app] 窗口可见性 -> ' + (v ? 'visible' : 'hidden'));
      try { win.webContents.send('win-visible', v); } catch (e) {}
    };
    ['show', 'hide', 'minimize', 'restore'].forEach((ev) => win.on(ev, pushVisible));
    win.webContents.on('did-finish-load', () => { _vis = null; pushVisible(); });
    win.loadFile(path.join(__dirname, 'tv_ui.html'));
    win.webContents.on('console-message', (e, level, message) => {
      log('[renderer L' + level + '] ' + message);
    });
    win.webContents.on('did-finish-load', () => log('[app] page loaded'));
    win.webContents.on('did-fail-load', (e, code, desc, url) => log('[did-fail] ' + code + ' ' + desc + ' ' + url));
    win.webContents.on('render-process-gone', (e, d) => log('[renderer gone] ' + JSON.stringify(d)));
    win.on('closed', () => { win = null; });
  }
  app.on('ready', () => {
    createWindow();
    // 启动 90 秒后检查：本月没同步过才跑，播放中会自动推迟
    setTimeout(() => {
      channelSync.runSync().then((r) => log('[sync] ' + JSON.stringify(r && r.report ? r.report : r)))
        .catch((e) => log('[sync] 失败: ' + (e && e.message)));
    }, 90 * 1000);
  });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  app.on('window-all-closed', () => app.quit());
  // 退出时收掉轮播解析用的无头 Edge，避免残留后台进程
  app.on('will-quit', () => {
    try { channelSync.stop(); } catch (e) {}
    try { if (edgeProc && !edgeProc.killed) edgeProc.kill(); } catch (e) {}
  });
  log('[app] electron main started');
} else if (require.main === module) {
  // 纯 Node：只跑代理（验证用），Ctrl+C 退出
  process.on('SIGINT', () => process.exit(0));
}

module.exports = { startProxy, serveProxy };

// 官方播放页 webview 专用 preload：
// 1) 把鼠标/键盘活动转发给主界面，让主界面的控件条能正常自动隐藏
// 2) 检测官方页"不可播"（提示文案 / video 报错 / 长时间无 video），通知主界面回退到普通源
const { ipcRenderer } = require('electron');

function toHost(channel) {
  try { ipcRenderer.sendToHost(channel); } catch (e) {}
}

// ---- 1) 活动转发 ----
// 只转发真实用户输入：官方播放器自身会派发合成 mousemove(如自动隐藏控制条)，需过滤，否则控件永远不隐藏
let lastPoke = 0;
function poke(e) {
  if (e && e.isTrusted === false) return;
  const t = Date.now();
  if (t - lastPoke < 250) return;
  lastPoke = t;
  toHost('ntv-poke');
}
['mousemove', 'mousedown', 'wheel', 'touchstart', 'keydown'].forEach(function (ev) {
  window.addEventListener(ev, poke, true);
});

// ---- 2) 不可播检测 ----
const startedAt = Date.now();
const isCntv = location.hostname === 'networktv.cctv.com' && location.pathname === '/cntv';
// 央视频是 SPA：首页先出来、video 后挂上，不能按「页面加载完没 video 就回退」处理，否则秒退
const isYsp = /yangshipin\.cn$/i.test(location.hostname);
// 中教台频道页：播放器在跨域 iframe(video.cetv.cn) 里，父页 querySelector('video') 恒为 null，
// 所以不能按「没有 video 就回退」，只能看 iframe 的 src 有没有挂上 livecut 的 mp4 地址
const isCtv = /(^|\.)centv\.cn$/i.test(location.hostname) && location.pathname.indexOf('/cetv') === 0;
let failReported = false;
function checkFail() {
  if (failReported) return;
  const elapsed = Date.now() - startedAt;
  if (elapsed < 5000) return; // 前 5 秒是初始化窗口，不判

  const v = document.querySelector('#player video') || document.querySelector('video');
  const playing = !!(v && v.readyState >= 2 && !v.paused && v.videoWidth > 0);
  if (playing) return;

  const txt = document.body ? (document.body.innerText || '') : '';
  const badText = /暂不支持播放该视频内容|暂不支持播放该时段内容|该视频已下架|该视频不存在|不支持播放该视频内容|由于播出安排变更|本时段节目暂时无法播放|请移至移动端观看|节目暂时无法播放|由于版权原因/.test(txt);

  let bad = badText;
  // 中教台频道页：跨域 iframe 里的 video 探测不到，改为看 iframe src 是否已是直播切片
  if (isCtv) {
    const ifr = document.querySelector('#main iframe.play_iframe') || document.querySelector('iframe.play_iframe') || document.querySelector('#main iframe');
    const src = ifr ? (ifr.getAttribute('src') || '') : '';
    if (/\.mp4(\?|$)/i.test(src)) return;
    if (elapsed > 15000 && document.readyState === 'complete') bad = true;
    if (bad) { failReported = true; toHost('ntv-offfail'); }
    return;
  }
  // 频道页 403/404 时会被重定向到首页，此时页面只剩导航，永远等不到 video → 直接回退
  if (!bad && !isCntv && !isYsp && document.readyState === 'complete' &&
      !(location.hostname === 'tv.cctv.com' && location.pathname.indexOf('/live/') === 0)) bad = true;
  if (!bad && v && v.error) bad = true;
  // 页面已加载完但完全没有 video 元素（10s 后）；央视频是有节目时段才挂播放器，给到 10s 就判，
  // 这样没信号的卫视能尽快回退到后面的源，而不是一直黑着
  if (!bad && !v && document.readyState === 'complete' && (!isYsp || elapsed > 10000)) bad = true;
  // 央视频：给了 20s 仍然没有画面（分辨率为 0）或页面已经报错，判为官方页不可播
  if (!bad && isYsp && elapsed > 20000 && (!v || v.videoWidth === 0)) bad = true;

  if (bad) {
    failReported = true;
    toHost('ntv-offfail');
  }
}
setInterval(checkFail, 3000);

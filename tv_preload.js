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
  // 频道页 403/404 时会被重定向到首页，此时页面只剩导航，永远等不到 video → 直接回退
  if (!bad && !isCntv && document.readyState === 'complete' &&
      !(location.hostname === 'tv.cctv.com' && location.pathname.indexOf('/live/') === 0)) bad = true;
  if (!bad && v && v.error) bad = true;
  // 页面已加载完但完全没有 video 元素（10s 后）
  if (!bad && !v && document.readyState === 'complete') bad = true;

  if (bad) {
    failReported = true;
    toHost('ntv-offfail');
  }
}
setInterval(checkFail, 3000);

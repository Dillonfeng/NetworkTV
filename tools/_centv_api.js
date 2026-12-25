// 在官方页里用页面自身上下文测试播放接口（带 cookie/referer），并列出 iframe 与 video
(async function () {
  function j(u) {
    return fetch(u, { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (t) { return t.slice(0, 260); }).catch(function (e) { return 'ERR ' + e.message; });
  }
  var vids = [];
  [185, 222, 270, 188].forEach(function (v) { if (v) vids.push(v); });
  var out = { href: location.href.slice(0, 90), iframes: [], video: null, apis: {} };
  for (var i = 0; i < window.frames.length; i++) {
    out.iframes.push(String(window.frames[i].location.href).slice(0, 110));
  }
  var v = document.querySelector('video');
  if (v) out.video = { w: v.videoWidth, t: +v.currentTime.toFixed(1), src: (v.currentSrc || '').slice(0, 140) };
  var host = location.hostname === 'app.cetv.cn' ? '' : 'https://app.cetv.cn';
  var stem = out.href.indexOf('app.cetv.cn') >= 0 ? '' : 'https://app.cetv.cn';
  out.apis.getcontrol = await j(stem + '/video/player/getcontrol?stream_id=222&site_id=10001');
  out.apis.stream = await j(stem + '/video/player/stream?stream_id=222&site_id=10001');
  out.apis.video = await j(stem + '/video/player/video?sid=10001&vid=222&type=stream');
  out.apis.config = await j(stem + '/video/player/config?sid=10001&type=stream');
  out.txt = (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 160);
  return JSON.stringify(out, null, 1);
})()

(async function () {
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var items = Array.prototype.slice.call(document.querySelectorAll('.tv-main-con-r-list-left-imga'));
  var res = [];
  var seen = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var nm = (it.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 18);
    if (!nm || seen[nm]) continue;
    seen[nm] = 1;
    var before = location.href;
    try { it.click(); } catch (e) {}
    for (var k = 0; k < 20; k++) {
      await sleep(300);
      if (location.href !== before) break;
    }
    await sleep(2200);
    var m = /pid=(\d+)/.exec(location.href) || [];
    var v = document.querySelector('.tv-main-con-l video') || document.querySelector('video');
    res.push({ nm: nm, pid: m[1] || '', w: v ? v.videoWidth : 0, rs: v ? v.readyState : -1, t: v ? +v.currentTime.toFixed(1) : -1 });
  }
  return JSON.stringify(res);
})()

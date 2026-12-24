(function () {
  var ifs = [].map.call(document.querySelectorAll('iframe'), function (f) { return (f.getAttribute('src') || '').slice(0, 140); });
  var v = document.querySelector('video');
  return JSON.stringify({
    href: location.href.slice(0, 90),
    iframes: ifs,
    video: v ? { w: v.videoWidth, t: +v.currentTime.toFixed(1), src: (v.currentSrc || '').slice(0, 130) } : null,
    txt: (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 160)
  });
})()

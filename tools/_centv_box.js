(function () {
  var f = document.querySelector('iframe');
  var chain = [];
  var el = f;
  for (var i = 0; i < 6 && el; i++, el = el.parentElement) chain.push(el.tagName + '.' + (el.className || '').toString().slice(0, 70) + '#' + (el.id || ''));
  var box = f && f.parentElement && f.parentElement.parentElement ? f.parentElement.parentElement : null;
  return JSON.stringify({
    chain: chain,
    iframeAttrs: f ? { src: (f.getAttribute('src') || '').slice(0, 90), cls: f.className, w: f.clientWidth, h: f.clientHeight } : null,
    siblings: box ? [].slice.call(box.children).map(function (c) { return c.tagName + '.' + (c.className || '').toString().slice(0, 40); }).slice(0, 8) : []
  });
})()

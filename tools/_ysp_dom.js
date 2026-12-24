(function () {
  var out = [];
  var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  var n;
  while ((n = tw.nextNode())) {
    var t = (n.textContent || '').trim();
    if (!/^CCTV|^CGTN|卫视/.test(t)) continue;
    var el = n.parentElement;
    var ch = [];
    for (var i = 0; i < 4 && el; i++, el = el.parentElement) ch.push(el.tagName + '.' + (el.className || '').toString().slice(0, 60));
    out.push({ t: t.slice(0, 24), ch: ch.join(' < ') });
    if (out.length >= 16) break;
  }
  return JSON.stringify({ n: out.length, items: out }, null, 1);
})()

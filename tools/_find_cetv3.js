const fs = require('fs'), path = require('path');
const out = [];
function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.isDirectory()) { if (!/shots|frames|farm/.test(f)) walk(p); continue; }
    if (st.size > 6e6) continue;
    let s; try { s = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
    const L = s.split(/\r?\n/);
    for (let i = 0; i < L.length; i++) {
      if (!/cetv.?3/i.test(L[i])) continue;
      const around = [L[i - 1] || '', L[i] || '', L[i + 1] || ''].join(' ');
      const m = around.match(/https?:\/\/[^\s"',]+/g) || [];
      m.forEach(u => { if (!/\.(png|jpg|jpeg|webp|svg)(\?|$)/i.test(u)) out.push(u); });
    }
  }
}
walk('data');
console.log([...new Set(out)].join('\n') || '(none)');

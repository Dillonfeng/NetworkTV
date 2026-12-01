const fs = require('fs');
const p = 'tools/fix_one.js';
let s = fs.readFileSync(p, 'utf8');
if (s.indexOf('> 32000') < 0) s = s.replace('> 60000', '> 32000');
if (s.indexOf('过慢') < 0) {
  s = s.replace(
    'seen.add(pick.u); content += pick.dur; bytes += seg.size; ms += seg.ms;',
    'if (seg.ms > 14000) { r.reason = \'单片过慢\'; break; }\n    seen.add(pick.u); content += pick.dur; bytes += seg.size; ms += seg.ms;'
  );
}
fs.writeFileSync(p, s, 'utf8');
console.log('patched:', s.indexOf('> 32000') >= 0, s.indexOf('过慢') >= 0);

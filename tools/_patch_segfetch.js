const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');
const before = s;

const oldSeg = [
  'async function segFetch(u) {',
  '  const hit = segCacheGet(u);',
  "  if (hit) { console.log('[seg] HIT  ' + u.slice(-50)); return Promise.resolve(hit); }",
  '  const inf = SEG_INFLIGHT.get(u);',
  '  if (inf) return inf;',
  '  const p = (async () => {',
  '    while (segActive >= SEG_MAX_ACTIVE) await new Promise(r => setTimeout(r, 120));',
  '    segActive++;',
].join('\n');

const newSeg = [
  '// isPrefetch=true: 后台预取，受 SEG_MAX_PREFETCH 限制，有播放请求在等时主动让路',
  'async function segFetch(u, isPrefetch) {',
  '  const hit = segCacheGet(u);',
  "  if (hit) { console.log('[seg] HIT  ' + u.slice(-50)); return Promise.resolve(hit); }",
  '  const inf = SEG_INFLIGHT.get(u);',
  '  if (inf) return inf;',
  '  const p = (async () => {',
  '    if (isPrefetch) {',
  '      // 预取：有播放请求在等就让路；预取自身并发不超过 SEG_MAX_PREFETCH',
  '      while (segPlayWait > 0 || segPrefetchActive >= SEG_MAX_PREFETCH || segActive >= SEG_MAX_ACTIVE) {',
  '        await new Promise(r => setTimeout(r, 80));',
  '      }',
  '      segPrefetchActive++;',
  '    } else {',
  '      // 播放请求：最高优先，只受总并发上限约束',
  '      segPlayWait++;',
  '      try {',
  '        while (segActive >= SEG_MAX_ACTIVE) await new Promise(r => setTimeout(r, 60));',
  '      } finally { segPlayWait--; }',
  '    }',
  '    segActive++;',
].join('\n');

if (!s.includes(oldSeg)) {
  console.log('PATTERN_NOT_FOUND');
  process.exit(1);
}
s = s.replace(oldSeg, newSeg);

const oldFinally = '    } finally { segActive--; SEG_INFLIGHT.delete(u); }';
const newFinally = '    } finally { segActive--; if (isPrefetch) segPrefetchActive--; SEG_INFLIGHT.delete(u); }';
if (!s.includes(oldFinally)) {
  console.log('FINALLY_NOT_FOUND');
  process.exit(1);
}
s = s.replace(oldFinally, newFinally);

if (s === before) {
  console.log('NO_CHANGE');
  process.exit(1);
}
fs.writeFileSync(p, s, 'utf8');
console.log('segFetch patched OK');

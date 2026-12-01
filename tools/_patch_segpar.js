const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/main.js';
let s = fs.readFileSync(p, 'utf8');

const oldFn = `async function downloadSegParallel(u) {
  const hostOf = s => { try { return new URL(s).hostname; } catch (e) { return '?'; } };

  // 1) 探测 + 拿首段
  const probe = await getWithRedirects(u, 20000, 5, { range: 'bytes=0-' + (SEG_PAR_MIN - 1) });
  const pr = probe.res;
  const finalHost = hostOf(probe.url);
  if (pr.statusCode === 200) { SEG_NO_PAR.add(finalHost); return readAll(pr); }   // 不支持 Range
  if (pr.statusCode !== 206) {
    pr.resume(); SEG_NO_PAR.add(finalHost);
    return plainGet(u);
  }
  const first = await readAll(pr);
  const cr = pr.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total || first.length >= total) return first;      // 分片比阈值还小
  if (SEG_NO_PAR.has(finalHost)) return first.length >= total ? first : plainGet(u);

  // 2) 并发补齐剩余
  const start = first.length;
  const rest = total - start;
  const n = Math.min(SEG_PAR_N, Math.max(2, Math.ceil(rest / (256 * 1024))));
  const chunk = Math.ceil(rest / n);
  const tasks = [];
  for (let i = 0; i < n; i++) {
    const a = start + i * chunk;
    const b = Math.min(total - 1, start + (i + 1) * chunk - 1);
    if (a > b) break;
    tasks.push(fetchChunk(u, a, b));
  }
  try {
    const parts = await Promise.all(tasks);
    return Buffer.concat([first, ...parts]);
  } catch (e) {
    // 该上游拒绝并发分段 → 记住它，改单连接整包，保证正确性
    SEG_NO_PAR.add(finalHost);
    console.warn('[seg] parallel failed -> single (' + finalHost + '): ' + e.message);
    return plainGet(u, 3);
  }
}`;

const newFn = `// 每个上游 host 实测可用的最大并发路数。
// 关键约束：部分源对"单个分片"的请求次数有硬限制（实测 2-3 次），
// 超了直接 404，且降级重试也会 404（配额已耗尽）→ 分片彻底失败。
// 所以必须从保守值起步，成功了才往上爬，失败立刻回落到上一档并锁定。
const SEG_HOST_N = new Map();   // host -> 已验证可用的最大并发
const SEG_HOST_CAP = new Map();  // host -> 已验证不可超过的上限（失败样本）
const SEG_START_N = 2;

function planN(host, total) {
  const known = SEG_HOST_N.get(host);
  const cap = SEG_HOST_CAP.get(host) || SEG_PAR_N;
  if (known) return Math.min(known, cap);
  // 首次保守起步：配额受限的源（CCTV-5/16 这类）只容忍 2 路
  return Math.min(SEG_START_N, cap, Math.max(2, Math.ceil(total / (256 * 1024))));
}

async function downloadSegParallel(u) {
  const hostOf = s => { try { return new URL(s).hostname; } catch (e) { return '?'; } };

  // 1) 探测：bytes=0-0 只取 1 字节，尽可能少消耗该分片的请求配额
  const probe = await getWithRedirects(u, 20000, 5, { range: 'bytes=0-0' });
  const pr = probe.res;
  const finalHost = hostOf(probe.url);
  if (pr.statusCode === 200) { pr.resume(); SEG_NO_PAR.add(finalHost); return plainGet(u); }
  if (pr.statusCode !== 206) {
    pr.resume(); SEG_NO_PAR.add(finalHost);
    return plainGet(u);
  }
  await readAll(pr);
  const cr = pr.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total) { SEG_NO_PAR.add(finalHost); return plainGet(u); }
  if (total <= SEG_PAR_MIN) return plainGet(u);   // 小分片不值得并发

  // 2) 按该 host 的历史表现决定并发路数，一次性拉完整片（不再单独拿首段，省配额）
  const attempts = [];
  const base = planN(finalHost, total);
  for (const n of [base, 2, 1]) {
    if (n >= 1 && !attempts.includes(n)) attempts.push(n);
  }

  for (const n of attempts) {
    const chunk = Math.ceil(total / n);
    const tasks = [];
    for (let i = 0; i < n; i++) {
      const a = i * chunk;
      const b = Math.min(total - 1, (i + 1) * chunk - 1);
      if (a > b) break;
      tasks.push(fetchChunk(u, a, b, 1));
    }
    try {
      const parts = await Promise.all(tasks);
      const buf = Buffer.concat(parts);
      if (buf.length >= total) {
        // 成功：记录可用路数，并允许下次试探更高一档
        const prev = SEG_HOST_N.get(finalHost) || 0;
        if (n >= prev) SEG_HOST_N.set(finalHost, Math.min(SEG_PAR_N, n * 2));
        return buf;
      }
    } catch (e) {
      // 该档位超出源站配额 → 记下上限，继续降级
      if (n > 1) {
        const cap = SEG_HOST_CAP.get(finalHost);
        SEG_HOST_CAP.set(finalHost, Math.min(cap || SEG_PAR_N, n - 1));
        if (SEG_HOST_N.get(finalHost) > n - 1) SEG_HOST_N.set(finalHost, Math.max(1, n - 1));
        console.warn('[seg] N=' + n + ' failed (' + finalHost + '): ' + e.message + ' -> 降到 ' + (n - 1));
      }
    }
  }

  // 3) 兜底：整包单连接
  return plainGet(u, 3);
}`;

if (!s.includes(oldFn)) {
  console.log('FUNCTION_NOT_FOUND');
  process.exit(1);
}
s = s.replace(oldFn, newFn);
fs.writeFileSync(p, s, 'utf8');
console.log('downloadSegParallel patched OK');

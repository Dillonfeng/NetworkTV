#!/usr/bin/env node
/*
 * 轮播频道同步：扫描云图目录 → 用应用自身的解析链路实测 → 与 tv_ui.html 的 CH 做差异
 *
 * 用法：
 *   node tools/sync_channels.js              只体检并输出报告（不改文件）
 *   node tools/sync_channels.js --apply      把「实测可播的新频道」写入 CH，并移除连续失效条目
 *
 * 判定规则：
 *   - 新增：目录里有、CH 没有，且 /car 或 /cntv 能解析出可播地址
 *   - 保留：CH 里有，即使目录已无，只要还能解析（如《花千骨》），一律不动
 *   - 移除：只有连续两次实测都解析失败才移除，状态记录在 tools/_sync_state.json
 *   - 画质：实测视频高度 >=2160 记 4K，>=1080 记 1080p，>=720 记 720p，其余记 480p
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const UI = path.join(ROOT, 'tv_ui.html');
const STATE = path.join(ROOT, 'tools', '_sync_state.json');
const REPORT = path.join(ROOT, 'tools', '_sync_report.json');
const FFMPEG = path.join(ROOT, 'bin', 'ffmpeg.exe');
const HOST = 'http://nowtv-new.xiaoyouzb.cn';
const LOCAL = 'http://127.0.0.1:8321';
const UA = 'Mozilla/5.0';
const APPLY = process.argv.includes('--apply');

function catalogSign() {
  const t = Math.floor(Date.now() / 1000);
  return { nwtime: t, sign: crypto.createHash('md5').update('fungolive' + t).digest('hex') };
}
function decodeCatalog(data) {
  let s = String(data).slice(2);
  s = s.slice(0, 20) + s.slice(21);
  return Buffer.from(s, 'base64').toString('utf8');
}
async function getTag(tagId) {
  const { nwtime, sign } = catalogSign();
  const u = `${HOST}/channel/get_tag_list?tagId=${tagId}&nwtime=${nwtime}&sign=${sign}&uid=&s_ver=1.1.5`;
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  const j = await r.json();
  if (!j || j.code !== 0 || typeof j.data !== 'string') return [];
  try { return JSON.parse(decodeCatalog(j.data)); } catch (e) { return []; }
}
async function scanCatalog() {
  const map = new Map();
  for (let t = 0; t <= 220; t++) {
    let arr = [];
    try { arr = await getTag(t); } catch (e) { /* 单个 tag 失败不影响整体 */ }
    for (const it of arr) {
      const id = String(it.contentId || '');
      if (!id) continue;
      if (!map.has(id)) map.set(id, { id, name: it.tvName || it.title || '', type: it.playType || '', logo: it.tvLogo || it.coverUrl || '' });
    }
    await new Promise(r => setTimeout(r, 120));
  }
  return [...map.values()];
}

function portOpen(host, port) {
  return new Promise(resolve => {
    const s = net.connect({ host, port });
    s.setTimeout(800);
    s.on('connect', () => { s.destroy(); resolve(true); });
    s.on('timeout', () => { s.destroy(); resolve(false); });
    s.on('error', () => resolve(false));
  });
}
async function ensureServer() {
  if (await portOpen('127.0.0.1', 8321)) return null;
  const p = spawn(process.execPath, ['main.js'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 300));
    if (await portOpen('127.0.0.1', 8321)) return p;
  }
  throw new Error('本地代理 8321 启动失败');
}

// 仓库里只有 ffmpeg，没有 ffprobe；解一帧，从 stderr 的流信息里取分辨率
function probeHeight(m3u8) {
  try {
    const r = spawnSync(FFMPEG, ['-hide_banner', '-i', m3u8, '-frames:v', '1', '-f', 'null', '-'], { timeout: 25000, encoding: 'utf8' });
    const s = (r.stderr || '') + (r.stdout || '');
    const ms = [...s.matchAll(/(\d{3,4})x(\d{3,4})/g)];
    if (!ms.length) return 0;
    return Math.max(...ms.map(x => Number(x[2])));
  } catch (e) { return 0; }
}
function qualityOf(h) {
  if (h >= 2160) return '4K';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h > 0) return '480p';
  return '';
}

// 用应用自身的路由验证，保证和真实播放走同一条链路。
// 网页抓取会偶发超时，失败后重试两次，避免把偶发失败累计成“连续失效”而误删。
async function verify(entry, attempt = 0) {
  const kind = entry.type === 'carouse' ? 'car' : 'cntv';
  const t0 = Date.now();
  let out;
  try {
    const r = await fetch(`${LOCAL}/${kind}?tvId=${entry.id}`, { redirect: 'manual', signal: AbortSignal.timeout(45000) });
    const loc = r.headers.get('location') || '';
    if (kind === 'cntv') {
      const body = r.status === 200 ? await r.text() : '';
      out = { ok: r.status === 200 && body.length > 500 && body.includes('guid='), url: '', ms: Date.now() - t0, why: 'cntv page ' + r.status + '/' + body.length };
    } else if (r.status !== 302 || !/\/proxy\?/.test(loc)) {
      out = { ok: false, url: '', ms: Date.now() - t0, why: 'resolve ' + r.status };
    } else {
      const url = decodeURIComponent((loc.match(/[?&]u=([^&]+)/) || [])[1] || '');
      out = { ok: true, url: loc.startsWith('http') ? loc : LOCAL + loc, ms: Date.now() - t0, why: '' };
    }
  } catch (e) {
    out = { ok: false, url: '', ms: Date.now() - t0, why: e.message.slice(0, 60) };
  }
  if (!out.ok && attempt < 2) {
    await new Promise(r => setTimeout(r, 1500));
    return verify(entry, attempt + 1);
  }
  return out;
}

function parseCH(html) {
  const blocks = [];
  const re = /\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]/g;
  let m;
  while ((m = re.exec(html))) {
    const mc = m[6].match(/\/car\?tvId=(\d+)/);
    const mn = m[6].match(/\/cntv\?tvId=(\d+)/);
    if (!mc && !mn) continue;
    blocks.push({ start: m.index, end: re.lastIndex, name: m[1], cat: m[3], quality: m[4], tag: m[5], src: m[6], id: (mc || mn)[1], kind: mc ? 'car' : 'cntv' });
  }
  return blocks;
}

(async () => {
  console.log('扫描云图目录…');
  const catalog = await scanCatalog();
  const carousel = catalog.filter(x => x.type === 'carouse');
  console.log(`目录频道=${catalog.length}，其中轮播=${carousel.length}`);

  let html = fs.readFileSync(UI, 'utf8');
  const blocks = parseCH(html);
  const have = new Map(blocks.map(b => [b.id, b]));
  console.log(`CH 轮播条目=${blocks.length}（唯一 ${new Set(blocks.map(b => b.id)).size}）`);

  const server = await ensureServer();
  try {
    const names = new Set(blocks.map(b => b.name));
    const todo = [];
    for (const c of carousel) {
      if (have.has(c.id)) continue;
      if (names.has(c.name)) continue; // 同名频道已在库，避免重复添加
      todo.push({ ...c, isNew: true });
    }
    console.log(`待验证新增候选=${todo.length}`);

    const results = [];
    for (let i = 0; i < todo.length; i++) {
      const e = todo[i];
      const v = await verify(e);
      let h = 0;
      if (v.ok && v.url) h = probeHeight(v.url);
      results.push({ ...e, ...v, height: h, quality: qualityOf(h) });
      console.log(`${i + 1}/${todo.length} ${v.ok ? 'OK ' : 'BAD'} ${e.id} ${e.name} ${h ? h + 'p' : ''} ${v.ms}ms ${v.why}`);
    }

    // 现有条目：失效统计 + 画质标签校正
    const fails = [];
    const relabel = [];
    for (const b of blocks) {
      const v = await verify({ id: b.id, type: b.kind === 'car' ? 'carouse' : 'live' });
      if (!v.ok) { fails.push({ id: b.id, name: b.name, cat: b.cat, why: v.why }); continue; }
      if (!v.url) continue;
      const h = probeHeight(v.url);
      const q = qualityOf(h);
      if (h && q && q !== b.quality) relabel.push({ id: b.id, name: b.name, cat: b.cat, from: b.quality, to: q, height: h, src: b.src });
    }
    console.log(`\n现有条目失败=${fails.length}  画质标签需校正=${relabel.length}`);

    let state = {};
    if (fs.existsSync(STATE)) { try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { state = {}; } }
    const failIds = new Set(fails.map(f => f.id));
    for (const b of blocks) {
      const cur = state[b.id] || { fails: 0 };
      cur.fails = failIds.has(b.id) ? (cur.fails || 0) + 1 : 0;
      cur.name = b.name;
      state[b.id] = cur;
    }
    const removable = blocks.filter(b => (state[b.id] || {}).fails >= 2);
    fs.writeFileSync(STATE, JSON.stringify(state, null, 1));

    const report = {
      at: new Date().toISOString(),
      catalog: catalog.length,
      carousel: carousel.length,
      candidates: results,
      existingFails: fails,
      relabel,
      removable: removable.map(b => ({ id: b.id, name: b.name, cat: b.cat }))
    };
    fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));

    const addable = results.filter(x => x.ok && !have.has(x.id));
    console.log(`新增可入库=${addable.length}  待移除(连续失败)=${removable.length}`);
    console.log(`报告：${REPORT}`);

    if (APPLY) {
      let changed = 0;
      const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const r of relabel) {
        const re = new RegExp('(\\[\\s*"' + esc(r.name) + '"\\s*,\\s*"[^"]*"\\s*,\\s*"' + esc(r.cat) + '"\\s*,\\s*)"' + esc(r.from) + '"');
        const next = html.replace(re, '$1"' + r.to + '"');
        if (next !== html) { html = next; changed++; }
      }
      for (const b of removable) {
        html = html.replace(new RegExp('\\[\\s*"' + b.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[\\s\\S]*?"' + b.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\s*\\]\\s*,?\\s*\\n?'), '');
        changed++;
      }
      for (const a of addable) {
        const kind = a.type === 'carouse' ? 'car' : 'cntv';
        const block = `  [\n    "${a.name.replace(/"/g, '')}",\n    "",\n    "轮播",\n    "${a.quality || '720p'}",\n    "轮播",\n    "http://127.0.0.1:8321/${kind}?tvId=${a.id}"\n  ],\n`;
        html = html.replace(/var CH=\[\r?\n/, 'var CH=[\n' + block);
        changed++;
      }
      fs.writeFileSync(UI, html);
      console.log(`已写入 tv_ui.html，变更 ${changed} 条。下一步：npm run dist`);
    } else {
      console.log('未加 --apply，未修改任何文件。');
    }
  } finally {
    if (server) { try { server.kill(); } catch (e) {} }
  }
})();

#!/usr/bin/env node
/*
 * 全量扫描云图目录（tag 0-220 + 各省接口）→ 逐台取 get_channel_source
 * 输出 tools/_cloud_sources.json：
 *   { channels: [{ id, name, type, logo, tagIds, provs, sources:[...], migu:[pid], http:[url], protos:{...} }] }
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HOST = 'http://nowtv-new.xiaoyouzb.cn';
const UA = 'Mozilla/5.0';
const OUT = path.join(__dirname, '_cloud_sources.json');
const TAG_MAX = 220;
const PROVS = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '香港', '澳门', '台湾'];

function sign() {
  const t = Math.floor(Date.now() / 1000);
  return { nwtime: t, sign: crypto.createHash('md5').update('fungolive' + t).digest('hex') };
}
function decode(data) {
  let s = String(data).slice(2);
  s = s.slice(0, 20) + s.slice(21);
  return Buffer.from(s, 'base64').toString('utf8');
}
async function get(path, params) {
  const { nwtime, sign: sg } = sign();
  const q = new URLSearchParams(Object.assign({ nwtime, sign: sg, uid: '', s_ver: '1.1.5' }, params));
  const r = await fetch(`${HOST}${path}?${q}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  if (j && typeof j.data === 'string') {
    try { return { code: j.code, data: JSON.parse(decode(j.data)) }; } catch (e) { return { code: j.code, raw: decode(j.data) }; }
  }
  return { code: j && j.code, data: j && j.data, msg: j && j.msg };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function mapLimit(arr, limit, fn) {
  const ret = new Array(arr.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
    for (;;) {
      const k = idx++;
      if (k >= arr.length) return;
      ret[k] = await fn(arr[k], k);
    }
  });
  await Promise.all(workers);
  return ret;
}

function addEntry(map, it, extra) {
  const id = String(it.contentId || '');
  if (!id) return;
  let e = map.get(id);
  if (!e) {
    e = { id, name: it.tvName || it.title || '', type: it.playType || '', logo: it.tvLogo || it.coverUrl || '', tagIds: [], provs: [] };
    map.set(id, e);
  }
  if (!e.name) e.name = it.tvName || it.title || '';
  if (!e.type) e.type = it.playType || '';
  if (!e.logo) e.logo = it.tvLogo || it.coverUrl || '';
  if (extra && extra.tagId != null && !e.tagIds.includes(extra.tagId)) e.tagIds.push(extra.tagId);
  if (extra && extra.prov && !e.provs.includes(extra.prov)) e.provs.push(extra.prov);
}

function protoOf(src) {
  const m = String(src).match(/^([a-z0-9+.-]+):\/\//i);
  return m ? m[1].toLowerCase() : '(none)';
}

(async () => {
  const t0 = Date.now();
  const map = new Map();
  console.log('扫描 tag 0-' + TAG_MAX + ' …');
  for (let t = 0; t <= TAG_MAX; t++) {
    let arr = [];
    try { const r = await get('/channel/get_tag_list', { tagId: String(t) }); arr = Array.isArray(r.data) ? r.data : []; } catch (e) {}
    for (const it of arr) addEntry(map, it, { tagId: t });
    if (t % 20 === 0) console.log('  tag', t, '累计', map.size);
    await sleep(110);
  }
  console.log('扫描省份接口 …');
  for (const p of PROVS) {
    let arr = [];
    try { const r = await get('/channel/get_df_channel_by_province', { province: p }); arr = Array.isArray(r.data) ? r.data : []; } catch (e) {}
    for (const it of arr) addEntry(map, it, { prov: p });
    await sleep(150);
  }
  const list = [...map.values()];
  console.log('目录唯一频道=', list.length);

  const live = list.filter(x => x.type !== 'carouse');
  console.log('其中 live=', live.length, ' carouse=', list.length - live.length, '，开始取源 …');

  let done = 0;
  await mapLimit(live, 4, async (e) => {
    e.sources = []; e.migu = []; e.http = []; e.protos = {}; e.backUrl = '';
    try {
      const r = await get('/channel/get_channel_source', { tvId: e.id });
      const d = r.data || {};
      e.backUrl = d.backUrl || '';
      const labels = Array.isArray(d.sourceLabels) ? d.sourceLabels : [];
      for (const s of labels) {
        const src = String(s.source || '');
        if (!src) continue;
        const p = protoOf(src);
        e.protos[p] = (e.protos[p] || 0) + 1;
        e.sources.push({ src, quality: s.quality || '', qualityName: s.qualityName || '', tag: s.tag || '', from: s.from || '' });
        if (/^miguhd:\/\//i.test(src)) {
          const mm = src.match(/^miguhd:\/\/(\d+)/i);
          if (mm && !e.migu.includes(mm[1])) e.migu.push(mm[1]);
        } else if (/^https?:\/\//i.test(src) && /m3u8/i.test(src)) {
          if (!e.http.includes(src)) e.http.push(src);
        }
      }
      if (Array.isArray(d.backSourceLabels)) {
        for (const s of d.backSourceLabels) {
          const src = String(s.source || '');
          if (/^miguhd:\/\//i.test(src)) {
            const mm = src.match(/^miguhd:\/\/(\d+)/i);
            if (mm && !e.migu.includes(mm[1])) e.migu.push(mm[1]);
          }
        }
      }
    } catch (err) { e.err = String(err.message || err).slice(0, 80); }
    done++;
    if (done % 50 === 0) console.log('  取源', done, '/', live.length);
    await sleep(60);
  });

  const out = { at: new Date().toISOString(), total: list.length, channels: list };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const withMigu = list.filter(x => x.migu && x.migu.length).length;
  const withHttp = list.filter(x => x.http && x.http.length).length;
  const protoAll = {};
  for (const e of list) for (const [k, v] of Object.entries(e.protos || {})) protoAll[k] = (protoAll[k] || 0) + v;
  console.log('\n完成，用时', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  console.log('频道=', list.length, ' 有咪咕=', withMigu, ' 有HTTP-,3u8=', withHttp);
  console.log('协议分布=', JSON.stringify(protoAll));
  console.log('输出=', OUT);
})();

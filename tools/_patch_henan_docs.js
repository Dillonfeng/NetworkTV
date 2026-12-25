const fs = require('fs');
const CN = '\r\n';
// --- HANDOFF ---
const hp = 'E:/Home PC/NetworkTV/HANDOFF.md';
let h = fs.readFileSync(hp, 'utf8');
const NL = h.includes('\r\n') ? '\r\n' : '\n';
const sec = [
  '## 0.9 2026-12-22 河南区县挖掘（结论：公网几乎无源，仅新增陕州综合）',
  '',
  '**做法（可复用）**：',
  '1. 云图 `/channel/get_df_channel_by_province?province=河南` → 135 条（省级/市级/县级），逐条取源共 122 个 URL，',
  '   4 并发逐源「拉清单 + 下最后一片」算码率；',
  '2. 大象融媒 SRS：`tvpull.dxhmt.cn:9081/tv/<id>-1.m3u8` 暴力枚举 id（10000-12999、100000-111999，共 5000 个）；',
  '3. 河南联通 IPTV 节点 `124.90.45.52:9901/tsfile/live/<4位>_1.m3u8?key=txiptv` 枚举 0001-3999 并抓帧读台标；',
  '4. 县级「云上X」App（河南大象融媒，包名 `com.xsrm.news.*`，域名 `xsrm.cn`）。',
  '',
  '**结果**：',
  '- 云图 122 个源：**404 73**（dxhmt 未推流）、DNS 死 25、超时 14、**403 4**（河南联通 `123.6.9.146`，地市源）、',
  '  504 1，**在播 5 个**：上街 / 荥阳 / 新野 / 延津 / 永城新闻——全部已在库。',
  '- dxhmt 5000 个 id：**在播 7 个** = 上述 5 + `10902`（龙华有线，库内）+ **`11203` = 陕州综合**（三门峡陕州区，1080p/25fps/1.2Mbps/7 片）。',
  '- 河南 IPTV 节点 48 个在播频道全是央视/卫视/CGTN，**没有河南地市与区县台**。',
  '- 镜像与市级源现状：`live.dxhmt.cn` 全站超时；`zhpull.dxhmt.cn` 解析成功但 TCP 无响应（安阳/濮阳/焦作）；',
  '  `wshls.live.migucloud.com`（洛阳）不可达；`p6.vzan.com` NXDOMAIN（商丘）；`hebitv` 502（鹤壁）；',
  '  `tvlive.zmdtvw.cn` 超时（驻马店）；开封 `tvpull 10200-2` 404；济源 `19001` 404。',
  '- 县级「云上X」是统一后台，但 `xsrm.cn` 解析到 47.243.64.211 后不响应，拿不到统一频道接口；',
  '  其推流入口就是 dxhmt，而 dxhmt 上县级只有个别在推。',
  '',
  '**新增**：`["陕州综合","","河南","1080p","HD","http://tvpull.dxhmt.cn:9081/tv/11203-1.m3u8"]`（CH 1175 条）。',
  '',
  '**实测**：窗口在前台时 25fps 连续出帧、ct 1s/s、无黑屏无卡顿（`blackdetect` 也 0 命中）；',
  '窗口不可见（最小化/被遮挡）时 Chromium 停帧，会触发 `[black]` 误判并重建——日志里的 6 次黑屏是测试姿势造成的，不是源的问题。',
  '',
  '**待修**：窗口隐藏时 `document.visibilityState` 在 webview renderer 里仍可能报 `visible`，',
  '导致最小化时自伤（重建/报「源黑屏」）。建议主进程用 `win.isVisible()` 广播给页面，再决定是否判黑屏。',
  '',
  '---',
  '',
  ''
].join(NL);
const anchor = NL + '## 0.8 2026-12-22';
if (h.split(anchor).length - 1 !== 1) { console.log('HANDOFF 锚点异常'); process.exit(1); }
h = h.replace(anchor, NL + sec + '## 0.8 2026-12-22');
h = h.replace(/^更新时间：.*$/m, '更新时间：2026-12-22 16:20');
fs.writeFileSync(hp, h, 'utf8');

// --- SKILL ---
const sp = 'E:/Home PC/NetworkTV/.trae/skills/networktv-channel-add/SKILL.md';
let s = fs.readFileSync(sp, 'utf8');
const snl = s.includes('\r\n') ? '\r\n' : '\n';
const add = [
  '- **河南区县/地市（2026-12-22 全查）**：云图河南 135 条里 122 个源只有 5 个在播（上街/荥阳/新野/延津/永城新闻）；',
  '  dxhmt `tvpull.dxhmt.cn:9081/tv/<id>-1.m3u8` 枚举 10000-12999 与 100000-111999 仅 7 路在推（新增陕州综合 11203）；',
  '  `live.dxhmt.cn` 全站超时、`zhpull.dxhmt.cn` TCP 无响应（安阳/濮阳/焦作）、河南联通 `123.6.9.146` 403（非省内网络）、',
  '  `124.90.45.52:9901` 只有央视/卫视；县级「云上X」App 统一后台 `xsrm.cn` 不响应。别再重复枚举。',
  ''
].join(snl);
s = s.replace(/\s*$/, '') + snl + add;
fs.writeFileSync(sp, s, 'utf8');
console.log('HANDOFF + SKILL 已更新');

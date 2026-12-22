const fs = require('fs');

// ---- SKILL.md ----
const SP = 'E:/Home PC/NetworkTV/.trae/skills/networktv-channel-add/SKILL.md';
let sk = fs.readFileSync(SP, 'utf8');
if (!sk.includes('/hntv?c=')) {
  const sec = `### 大象网（河南广播电视台省级台，2026-12-22 打通）
- 页面 https://static.hntv.tv/kds/ （「看电视」H5），接口 \`https://pubmod.hntv.tv/program/getAuth/live/class/program/11/\`
- 请求头两个都必填：\`sign = sha256('6ca114a836ac7d73' + unix秒)\`（hex 小写）、\`timestamp = unix秒\`；不带回 \`{"code":-2,"msg":"sign签名校验失败"}\`
- 返回 13 路：\`name / cid / streams[] / video_streams[]\`。
  - \`streams[0]\` 是 hndt 自家 CDN 的 \`tokenhash\` 地址（本机实测**一律 403**，别用）
  - \`video_streams[0]\` 是腾讯云转码流（\`wsSecret/wsTime\`，约 4 小时过期），**13 路全部 1080p H.264 + AAC**
- 已实现 \`/hntv?c=<cid>\`（也支持 \`?n=<台名>\`，但 CH 里用 cid，避免中文百分号编码在播放链路里被二次转义）：
  内部拉列表（缓存 20 分钟）→ 302 到 \`/proxy?u=<video_streams[0]>\`
- cid 对照：都市 141 / 民生 146 / 法治 147 / 公共 151 / 乡村 152 / 电视剧 148 / 新闻 149 /
  河南卫视 145 / 梨园 154 / 文物宝库 155 / 武术 156 / 国学 194 / 欢腾购物 150
- 河南卫视原本挂在 \`OFF_YSP\`（pid 600002525）走央视频 webview，现已移除该映射，改走原生 1080p 流

`;
  const anchor = '### 芒果 TV（湖南省级台的低码率备源）';
  if (!sk.includes(anchor)) throw new Error('SKILL 锚点未找到');
  sk = sk.replace(anchor, sec + anchor);
  fs.writeFileSync(SP, sk, 'utf8');
  console.log('SKILL.md 已追加 hntv 小节');
} else console.log('SKILL.md 已有');

// ---- HANDOFF.md ----
const HP = 'E:/Home PC/NetworkTV/HANDOFF.md';
let h = fs.readFileSync(HP, 'utf8');
h = h.replace(/^更新时间：.*$/m, '更新时间：2026-12-22 17:35');
h = h.replace(/^当前产物：.*$/m, '当前产物：`dist\\win-unpacked\\NetworkTV.exe`（2026-12-22 17:28 重打包：河南省级 13 路，CH 1187 条）');
const sec10 = `## 0.10 2026-12-22 河南省级台补齐（方案 2，已落地 13 路 1080p）

**结论：河南省级台不用内嵌网页播放器，拿到了原生 1080p 流。** 用户给的「网页版可以内嵌」授权这次没用上。

**接口（逆向 \`static.hntv.tv/kds\` 的 \`kds.05f27053.js\`）**
- \`https://pubmod.hntv.tv/program/getAuth/live/class/program/11/\`，请求头 \`sign\` + \`timestamp\`。
- 签名试错过程：md5(n+t)、md5(t+n)、大写 MD5、sha1 全回 \`{"code":-2,"msg":"sign签名校验失败"}\`；
  **\`sha256("6ca114a836ac7d73" + unix秒)\` 通过**（hex 小写）。

**两套流的实测差异（关键）**
- \`streams[0]\`：\`tv4b.hndt.com/tv/<id>_transios/playlist.m3u8?tokenhash=…\` —— **一律 403**
  （带不带 token、http/https、Chrome/iOS UA、加 \`Referer: static.hntv.tv\` 都 403；边缘节点 \`x-via: PS-CAN\`，空 body）。
- \`video_streams[0]\`：腾讯云 \`tvcdn.stream3.hndt.com\` 或 \`dxtx.hntv.tv\`，\`wsSecret/wsTime\`（与 token 同为 4 小时窗口）——
  **13 路全部可播**，master 列表 200 后给带 \`wsBindIP=2\` 的二级地址，本机 IP 直取正常。

**实现**
- \`main.js\` 新增 \`/hntv?c=<cid>\`（也支持 \`?n=<台名>\`）：按名字/cid 选台 → 302 到 \`/proxy?u=<video_streams[0]>\`；
  列表缓存 20 分钟（\`_hntvList\`，并发合并到一次请求）。
- \`getWithRedirects\` 增加 Referer 规则：\`*.hndt.com\` / \`*.hntv.tv\` → \`https://static.hntv.tv/\`。
- CH 新增 12 条（河南都市/民生/法治/公共/乡村/电视剧/新闻/梨园/文物宝库/武术世界/国学/欢腾购物），
  河南卫视把原生 1080p 源插到首位（原 4 条兜底保留）。**CH 1175 → 1187 条。**

**踩到的两个坑**
1. CH 里最早用的是 \`/hntv?n=<中文>\`，\`河南卫视\`/\`河南乡村\` 起播失败（\`rs=0\`、无 src）；
   改 \`?c=<cid>\` 后正常。CH 里带中文参数的本地端点一律用数字 id，别赌编码链路。
2. \`河南卫视\` 起播直接跳到 \`[play] -> yangshipin webview 600002525\`，根本没走我们加的源——
   因为 \`OFF_YSP\` 里挂着它的央视频 pid，而该 pid 现在放不出来。**已从 \`OFF_YSP\` 删除河南卫视**，改走原生流。

**实测（打包后 CDP 逐个抽验，窗口前台）**
- 13 路里 12 路 2~3s 起播、0 卡顿 0 黑屏；\`河南乡村\` 偶发 12s 才起播（低码率 ~350kbps），连测两次都是 2s，属偶发抖动。
- 河南省级台此前只有 1 条「河南卫视」（576p、IPTV 中转），现在 13 路 1080p。

**区县结论不变**：河南县级融媒体只做 App 内活动直播，公网没有 24h 频道流（见 §0.9）。

---

`;
h = h.replace('## 0.9 2026-12-22', sec10 + '## 0.9 2026-12-22');
fs.writeFileSync(HP, h, 'utf8');
console.log('HANDOFF.md 已加 §0.10');

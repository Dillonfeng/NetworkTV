const fs=require("fs");
const p="G:/Home PC/NetworkTV/docs/CHANNEL_STATUS.md";
let t=fs.readFileSync(p,"utf8");
t=t.replace("| 烟台经济科技 | 720p | live.yantaitv.cn/27f84144... | ✅ 本轮新加 |","| 烟台经济科技 | 720p | live.yantaitv.cn/27f84144... | 不收录：播放器实测 18.75fps、buf 0，上游节奏不足 |");
t=t.replace("| 烟台影视频道 | 720p | live.yantaitv.cn/e9f1d904... | ✅ 本轮新加 |","| 烟台影视频道 | 720p | live.yantaitv.cn/e9f1d904... | 不收录：播放器实测 13.1fps，会明显卡 |");
t=t.replace("合计：山东已收录 15 个台（青岛 6 + 烟台 4 + 潍坊 1 + 青州 1 + 东营 2 + 德州 1 + 菏泽 2 + 日照 1，另山东卫视 1 个省级）。","合计：山东已收录 13 个台（青岛 6 + 烟台 2 + 潍坊 1 + 青州 1 + 东营 2 + 德州 1 + 菏泽 2 + 日照 1，另山东卫视 1 个省级）。烟台经济科技/影视频道两条虽能拉到 720p，但播放器帧率只有 18.75/13.1fps 且缓冲见底，按不卡优先不收录。");
fs.writeFileSync(p,t,"utf8");
console.log("doc ok, 剩余待找计数="+(t.match(/待找/g)||[]).length);
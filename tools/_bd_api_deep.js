// 深挖北斗融媒 dex：找 Retrofit 注解路径 + 直播相关 URL 拼装
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
const dexes = fs.readdirSync(OUT).filter(f => /\.dex$/.test(f)).map(f => path.join(OUT, f));
const hits = new Map();
// Retrofit @GET("xxx") / @POST("xxx") 的路径常量：短、含 /、无扩展名
const re = /["'](\/?[a-zA-Z][a-zA-Z0-9_]*(?:\/[a-zA-Z0-9_\-{}]{1,40}){1,5})["']/g;
const BAD = /^(L|android|java|kotlin|kotlinx|com\/google|org\/|io\/|androidx)/;
for (const f of dexes) {
  const s = fs.readFileSync(f).toString('latin1');
  let m;
  while ((m = re.exec(s))) {
    const v = m[1];
    if (BAD.test(v)) continue;
    if (/\.(png|jpg|css|js|ttf|so|xml|html|json|m3u8)$/i.test(v)) continue;
    // 只保留像业务接口的（含关键词，或层级较深）
    if (!/live|tv|channel|video|program|media|play|zb|app|api|home|index|list|detail|column|nav/i.test(v)) continue;
    if (v.length < 6) continue;
    hits.set(v, (hits.get(v) || 0) + 1);
  }
}
console.log('=== 疑似接口路径(' + hits.size + ') ===');
[...hits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([v, c]) => console.log(String(c).padStart(4), v));

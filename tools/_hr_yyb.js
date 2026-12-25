// 应用宝详情页：找目标 APK 的真实下载字段
const https = require('https');
const UA = 'Mozilla/5.0 (Linux; Android 11; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const PKG = 'com.tenma.ventures.bjhrhhhxvl';
https.get('https://sj.qq.com/appdetail/' + PKG, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN' }, timeout: 15000 }, (r) => {
  let d = ''; r.setEncoding('utf8'); r.on('data', (c) => { if (d.length < 1200000) d += c; });
  r.on('end', () => {
    console.log('HTTP', r.statusCode, 'bytes', d.length);
    // 1) 所有 imtt/dd.qq.com 链接
    const imtt = d.match(/https?:\/\/[^"'\s\\]{0,120}(?:imtt|dd\.qq\.com)[^"'\s\\]{0,160}/gi) || [];
    console.log('imtt 链接:', [...new Set(imtt)].slice(0, 6).join('\n  '));
    // 2) 含包名的片段
    let i = d.indexOf(PKG);
    let n = 0;
    while (i >= 0 && n < 4) { console.log('包名上下文[' + n + ']:', d.slice(Math.max(0, i - 260), i + 260).replace(/\s+/g, ' ')); i = d.indexOf(PKG, i + 1); n++; }
    // 3) 下载相关字段名
    const f = d.match(/"(apkUrl|downloadUrl|downUrl|fileUrl|url_?apk|android_?url)"\s*:\s*"[^"]{0,180}"/gi) || [];
    console.log('下载字段:', [...new Set(f)].slice(0, 8).join('\n  '));
  });
}).on('error', (e) => console.log('ERR', e.message));

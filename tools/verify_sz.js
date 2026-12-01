// 验证深圳广电签名算法
const crypto = require('crypto');
function md5(s) { return crypto.createHash('md5').update(s, 'utf8').digest('hex'); }

// 安全的 Z 函数（避免乱码崩溃）
function b64decodeSafe(s) {
  try {
    // Node buffer 用 utf8 ascii-safe 解码
    const buf = Buffer.from(s, 'base64');
    return buf.toString('latin1'); // 保留所有字节
  } catch (e) { return ''; }
}
function Z(a) {
  if (typeof a !== 'string') a = String(a);
  var b = a.length - Math.floor(a.length / 2);
  a = a.substr(b) + a.substr(0, b);
  var rev = a.split('').reverse().join('');
  return b64decodeSafe(rev);
}

// 黄金样本
const apiKey = 'XYoJXc==QbiN';
const tApi = 1796028838;
const id = '4azbkoY';
const apiToken = '25868f96c242a8c9fa1e9b2884713311';
const expectedSign = 'b6ce6071752fef04cd79152a4c37133e';
const tHex = '6b0d55c6';
const expectedRelPath = '/4azbkoY/500/qrhasbm.m3u8';

console.log('=== 1. Z 解码 API 返回值 ===');
const dec = Z(apiKey);
console.log('Z("' + apiKey + '") = ' + JSON.stringify(dec));
console.log('等于 "qrhasbm"?', dec === 'qrhasbm');

console.log('\n=== 2. 模板字符串 ===');
const tpl = Z('1e9t0e9R3e9B');
console.log('tpl = ' + JSON.stringify(tpl));

console.log('\n=== 3. token 计算 ===');
// agent 说 token 里有一个固定字符串，让我试常见候选
const candidates = [
  'MzQ=',          // Z 解码后可能是 'Ì'
  'lJHdTVmdpxkd0V3Y3EDMy0WYlJHR81WY',  // 之前发现的 secret key
  'szgd',
  'sztv',
  '',              // 空
];
// 先算 Z("MzQ=")
const zMzQ = Z('MzQ=');
console.log('Z("MzQ=") 字节:', JSON.stringify(zMzQ), ' charCodes:', [...zMzQ].map(c=>c.charCodeAt(0)));
candidates.forEach(c => {
  const zVal = Z(c);
  const r1 = md5(String(tApi) + id + zVal);
  const r2 = md5(String(tApi) + id + c);
  const mark1 = r1 === apiToken ? '<<MATCH' : '';
  const mark2 = r2 === apiToken ? '<<MATCH' : '';
  console.log('  md5(t+id+Z("' + c.slice(0,20) + '")) = ' + r1 + mark1);
  console.log('  md5(t+id+"' + c.slice(0,20) + '")     = ' + r2 + mark2);
});

console.log('\n=== 4. sign 计算 ===');
const K = dec;                  // API 返回值经 Z 解密
const P = expectedRelPath;      // /{liveId}/{quality}/{key}.m3u8
const t = tHex;                 // hex 时间戳
const signSrc = tpl.replace('{K}', K).replace('{P}', P).replace('{t}', t);
console.log('  tpl = ' + JSON.stringify(tpl));
console.log('  K (API dec) = ' + JSON.stringify(K));
console.log('  P (relPath) = ' + P);
console.log('  t (hex) = ' + t);
console.log('  signSrc = ' + JSON.stringify(signSrc));
const sign = md5(signSrc);
console.log('  computed sign = ' + sign + '  expected = ' + expectedSign);
console.log('  MATCH? ' + (sign === expectedSign));

console.log('\n=== 5. t hex -> unix ===');
const tUnix = parseInt(tHex, 16);
console.log('  tHex ' + tHex + ' -> unix ' + tUnix + ' (API t=' + tApi + ', diff=' + (tUnix - tApi) + 's)');

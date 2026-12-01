const crypto = require('crypto');
function md5(s) { return crypto.createHash('md5').update(s, 'utf8').digest('hex'); }
function b64decodeSafe(s) { try { return Buffer.from(s, 'base64').toString('latin1'); } catch (e) { return ''; } }
function Z(a) { if (typeof a !== 'string') a = String(a); var b=a.length-Math.floor(a.length/2);a=a.substr(b)+a.substr(0,b);return b64decodeSafe(a.split('').reverse().join('')); }

const tpl = Z('1e9t0e9R3e9B');
const Hk = Z('ygWZiZTOnlTby1Ga2AnNwZzdvpWZ==wNnlHe6BDcilzd5tWNxR2Yl52a');
const relPath = '/4azbkoY/500/qrhasbm.m3u8';
const tHex = '6b0d55c6';
const expectedSign = 'b6ce6071752fef04cd79152a4c37133e';

let s = tpl.replace('{K}', Hk).replace('{P}', relPath).replace('{t}', tHex);
console.log('signSrc = ' + JSON.stringify(s));
console.log('computed = ' + md5(s));
console.log('expected = ' + expectedSign);
console.log('MATCH?   ' + (md5(s) === expectedSign));

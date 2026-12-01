const asar = require('G:/Home PC/NetworkTV/node_modules/@electron/asar');
const path = require('path');
const asarPath = 'G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar';
function read(f) { return asar.extractFile(asarPath, f).toString('utf8'); }
const html = read('tv_ui.html');
const main = read('main.js');
const m = html.match(/var CH=\[([\s\S]*?)\];/);
const arr = eval('[' + m[1] + ']');
console.log('asar CH count=' + arr.length);
const h = main.match(/const HEVC_URLS = new Set\(\[([\s\S]*?)\]\)/);
console.log('asar HEVC count=' + (h ? [...h[1].matchAll(/"([^"]+)"/g)].length : 'NA'));
['maxBufferLength:30', 'backBufferLength:30', 'fragLoadingMaxRetry:4', 'restartTr', 'recovCount', 'lastRecov', 'clearErr()', 'stopTranscode();trRetry=0', 'recoverCurrent'].forEach(k => {
  console.log('html ' + k + ' -> ' + html.includes(k));
});
['stopTrSession', 'dead:false', 'ffmpeg exit='].forEach(k => console.log('main ' + k + ' -> ' + main.includes(k)));
// 确认 7 台真死源不在列表
const dead7 = ['626065193','838153729','626064703','915512915','608935797','617290047','624878271'];
dead7.forEach(p => console.log('dead ' + p + ' present=' + html.includes(p)));

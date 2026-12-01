const asar = require('G:/Home PC/NetworkTV/node_modules/@electron/asar');
const asarPath = 'G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar';
const html = asar.extractFile(asarPath, 'tv_ui.html').toString('utf8');
const main = asar.extractFile(asarPath, 'main.js').toString('utf8');
const m = html.match(/var CH=\[([\s\S]*?)\];/);
console.log('CH=' + eval('[' + m[1] + ']').length);
['liveSyncDurationCount:5', 'liveMaxLatencyDurationCount:12', "liveSyncStabilization:'safe'", 'buf>2', '5000:12000'].forEach(k => console.log('html ' + k + ' -> ' + html.includes(k)));
['scale=1280:720', '2500k', 'hls_list_size', '+genpts', '-reconnect', 'scheduleRestart', 'restartScheduled', 'sig='].forEach(k => console.log('main ' + k + ' -> ' + main.includes(k)));

const asar = require('G:/Home PC/NetworkTV/node_modules/@electron/asar');
const main = asar.extractFile('G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar', 'main.js').toString('utf8');
['dead: false', 's.dead = true', 'stopTrSession(id)', 'setTimeout(() =>', 'trSessions.delete(id)'].forEach(k => console.log(k + ' -> ' + main.includes(k)));

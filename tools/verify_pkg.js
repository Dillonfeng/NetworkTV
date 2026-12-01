const asar=require('@electron/asar');
const t=asar.extractFile('G:/Home PC/NetworkTV/dist/win-unpacked/resources/app.asar','tv_ui.html').toString();
const rows=t.split('\n').filter(l=>l.startsWith('["')).length;
console.log('pkg len',t.length,'rows',rows,'PIPE',t.includes('PIPE_UI'),'sync10',t.includes('liveSyncDuration:10'));

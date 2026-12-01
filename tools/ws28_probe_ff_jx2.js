const { spawn } = require('child_process');
const FF='G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const url='http://112.27.5.218:9901/tsfile/live/faacts/0138_1.m3u8?key=txiptv&playlive=1&authid=0';
const ch=spawn(FF,['-hide_banner','-reconnect','1','-i',url,'-c','copy','-f','null','-'],{windowsHide:true});
let err='';
ch.stderr.on('data',d=>err+=d);
ch.on('exit',c=>{console.log('exit',c);console.log(err.slice(0,1500));});
setTimeout(()=>{try{ch.kill()}catch{};},15000);

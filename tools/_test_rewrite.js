const { execSync } = require('child_process');
const fs = require('fs');

// 直接 import 并调 rewritePlaylist
const mod = require('../main.js');
// main.js 没有 export rewritePlaylist，那我们直接读它
const mainCode = fs.readFileSync('../main.js', 'utf8');
const funcMatch = mainCode.match(/function rewritePlaylist[\s\S]*?^}/m);
const proxyPathMatch = mainCode.match(/function proxyPath[\s\S]*?^}/m);
const uriReMatch = mainCode.match(/const URI_RE = ([^;]+)/);

if(funcMatch && proxyPathMatch && uriReMatch){
  eval(uriReMatch[1]);
  eval(proxyPathMatch[0]);
  eval(funcMatch[0]);
  
  // 模拟 CloudFront 子 playlist
  const baseUrl = 'https://d2ugl2g2gz1giy.cloudfront.net/wbtv-xos1-input-1-audio_eng=96000-video=388000.m3u8';
  const text = fs.readFileSync('E:/Home PC/NetworkTV/temp_sub_playlist.txt', 'utf8').replace(/\r?\n/g,'\n');
  
  // 先把刚才 curl 到的保存
  fs.writeFileSync('E:/Home PC/NetworkTV/temp_sub_playlist.txt', '#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6.4, no desc\nwbtv-xos1-input-1-audio_eng=96000-video=388000-280562144.ts\n#EXTINF:6.4, no desc\nwbtv-xos1-input-1-audio_eng=96000-video=388000-280562145.ts\n');
  
  const text2 = fs.readFileSync('E:/Home PC/NetworkTV/temp_sub_playlist.txt', 'utf8');
  console.log('=== rewritePlaylist 输出 ===');
  const result = rewritePlaylist(text2, baseUrl);
  console.log(result);
  
  // 也测 variant manifest
  const variantText = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=565000\n/wbtv-xos1-xxx.m3u8\n';
  const result2 = rewritePlaylist(variantText, 'https://d2ugl2g2gz1giy.cloudfront.net/index.m3u8');
  console.log('\n=== variant manifest rewrite ===');
  console.log(result2);
}

// 从 EPG 提取天津全部频道 ID/名称；并探测播放页接口
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const j = JSON.parse(fs.readFileSync(path.join(__dirname, '_tj_iptv.json'), 'utf8'));
const data = j.result && j.result.data ? j.result.data : {};
const chans = [];
for (const grp of Object.keys(data)) {
  for (const id of Object.keys(data[grp])) {
    chans.push({ grp, id, name: data[grp][id].name, prog: (data[grp][id].items || []).length });
  }
}
console.log('分组:', Object.keys(data).join(','), '| 频道数', chans.length);
chans.forEach((c) => console.log('  [' + c.grp + ']', c.name, '|', c.id, '| 节目', c.prog));
fs.writeFileSync(path.join(__dirname, '_tj_channels.json'), JSON.stringify(chans, null, 1), 'utf8');

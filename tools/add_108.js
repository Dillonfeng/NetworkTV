const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i);
let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j];
 if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;}
 if(c==='"'||c==="'"){inStr=true;q=c;continue;}
 if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
function base(u){return u.split('|')[0];}
function U(code){return 'http://183.237.95.108:9901/tsfile/live/'+code+'_1.m3u8?key=txiptv&playlive=1&authid=0';}
let stats=[];
function addSrc(name,code){
  const items=CH.filter(c=>c[0]===name);
  if(!items.length){ stats.push('缺条目 '+name); return; }
  const u=U(code);
  items.forEach(function(c){
    if(String(c[5]).indexOf('183.237.95.108')>=0) return;
    const list=String(c[5]).split('|').filter(Boolean);
    // 插到最前：108 节点是无水印原生 HD，且带宽可多路叠加
    c[5]=[u].concat(list).join('|');
    stats.push('+源 '+name+' 108/'+code);
  });
}
const map=[['CCTV-1','1013'],['CCTV-2','1014'],['CCTV-4','1016'],['CCTV-5','1017'],['CCTV-6','1018'],['CCTV-7','1019'],['CCTV-8','1020'],['CCTV-9','1021'],['CCTV-10','1022'],['CCTV-11','1023'],['CCTV-12','1024'],['CCTV-13','1025'],['CCTV-15','1026'],['CCTV-5+','1027'],['CCTV-17','1028'],['CCTV-14','1096'],['CCTV-3','1077'],
 ['浙江卫视','1043'],['江苏卫视','1044'],['北京卫视','1045'],['湖北卫视','1049'],['天津卫视','1050'],['山东卫视','1051'],['四川卫视','1052'],['重庆卫视','1053'],['安徽卫视','1054'],['江西卫视','1061'],['广西卫视','1063'],['吉林卫视','1064'],['东南卫视','1065'],['河南卫视','1085'],['云南卫视','1086'],['甘肃卫视','1087'],['陕西卫视','1088'],['宁夏卫视','1089'],['青海卫视','1060']];
map.forEach(function(m){ addSrc(m[0],m[1]); });
function addCh(name,cat,res,code,ico){
  if(CH.some(c=>c[0]===name)) return;
  CH.push([name,ico||'',cat,res,res==='4K'?'4K':'HD',U(code)]);
  stats.push('新频道 '+name+' 108/'+code);
}
addCh('厦门卫视','卫视','720p','1055');
addCh('内蒙古卫视','卫视','720p','1039');
addCh('西藏卫视','卫视','720p','1034');
addCh('大湾区卫视','卫视','1080p','1036');
addCh('广东卫视4K','卫视','4K','1029');
addCh('卡酷少儿','其他','720p','1101');
addCh('嘉佳卡通','其他','1080p','1098');
addCh('广东少儿','广东','1080p','1097');
addCh('动漫秀场','其他','1080p','1104');
addCh('广东珠江','广东','1080p','1030');
addCh('广东新闻','广东','1080p','1031');
addCh('广东民生','广东','1080p','1032');
addCh('广东体育','广东','1080p','1033');
addCh('广东影视','广东','1080p','1038');
addCh('梅州综合','广东','1080p','1000');
// 序列化重建
const txt='var CH=['+CH.map(function(c){
  return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]';
}).join(',\n')+']';
n=n.slice(0,s)+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n, 'utf8');
console.log('CH 条数 '+CH.length);
console.log(stats.join('\n'));
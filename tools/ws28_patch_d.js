const fs=require('fs');
const root='G:\\Home PC\\NetworkTV\\';
// 备份
for(const f of ['tv_ui.html']){
  fs.writeFileSync(root+f+'.bak30',fs.readFileSync(root+f));
}
let ui=fs.readFileSync(root+'tv_ui.html','utf8').replace(/\r\n/g,'\n');

// 0) TR_URLS 先移除湖北死源条目，避免与 CH 行重复计数
const trDead='"http://8.137.121.66:20241/947472496",';
if(ui.indexOf(trDead)>=0) ui=ui.replace(trDead,'');

// 1) 9 台死源 URL 加 dead: 前缀
const deadPids=['790187291','947472496','849116810','947472502','956904896','849119120','956923145','608917627','738910535'];
for(const pid of deadPids){
  const old=`http://8.137.121.66:20241/${pid}`;
  const neu=`dead:http://8.137.121.66:20241/${pid}`;
  const c=ui.split(old).length-1;
  if(c!==1) throw new Error(`pid ${pid} count=${c}`);
  ui=ui.replace(old,neu);
}

// 2) CSS 置灰样式（插在 .card.playing::after 规则后）
const cssAnchor='.card.playing::after{content:"";position:absolute;inset:auto 10px 10px 10px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--live),transparent)}';
if(ui.indexOf(cssAnchor)<0) throw new Error('css anchor missing');
ui=ui.replace(cssAnchor, cssAnchor+'\n.card.dead{opacity:.45;filter:grayscale(.7)}\n.card.dead .live{background:#666}');

// 3) play() 拦截 dead 源
const playAnchor=' stopTranscode();trRetry=0;S.lastPos=0;S.lastPosAt=null;S.recovCount=0;S.lastRecov=0;';
if(ui.indexOf(playAnchor)<0) throw new Error('play anchor missing');
const deadGuard=' if(c[5]&&c[5].indexOf("dead:")===0){S.playStarted=true;showErr("该频道源暂不可用");return;}\n'+playAnchor;
ui=ui.replace(playAnchor,deadGuard);

// 4) renderGrid 置灰 + 文案
const liveAnchor="var live=document.createElement('span');live.className='live';live.textContent='LIVE';";
if(ui.indexOf(liveAnchor)<0) throw new Error('live anchor missing');
ui=ui.replace(liveAnchor, liveAnchor);
const gridAnchor="d.appendChild(lg);d.appendChild(tag);d.appendChild(live);d.appendChild(nm);d.appendChild(gp);";
if(ui.indexOf(gridAnchor)<0) throw new Error('grid anchor missing');
ui=ui.replace(gridAnchor,
  "var isDead=c[5]&&c[5].indexOf('dead:')===0;if(isDead){d.classList.add('dead');live.textContent='无信号';}\n  "+gridAnchor);

fs.writeFileSync(root+'tv_ui.html',ui);
console.log('D patched. dead pids:',deadPids.length);
console.log('dead rows:',(ui.match(/dead:http/g)||[]).length);

const c=require('crypto');
const t=Math.round(Date.now()/1000);
const tk=c.createHash('md5').update('24cf03ec5ba91ad4954b6b69d8cba3f5'+t).digest('hex');
const u='https://quehuamvc.ijntv.cn/loopvideo/03905444d565e82c4eda566afa18608e.m3u8?tk='+tk+'&t='+t;
console.log(u);

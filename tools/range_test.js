(async function(){
 var t=await (await fetch('http://183.237.95.108:9901/tsfile/live/1014_1.m3u8?key=txiptv&playlive=1&authid=0')).text();
 var seg=t.split('\n').filter(function(l){return /^live_/.test(l);})[0];
 var u='http://183.237.95.108:9901/tsfile/live/'+seg;
 var r=await fetch(u,{headers:{Range:'bytes=0-1048575'}});
 console.log('status',r.status,'content-range',r.headers.get('content-range'),'len',r.headers.get('content-length'));
 var b=Buffer.from(await r.arrayBuffer()); console.log('got bytes',b.length);
 var b2=Buffer.from(await (await fetch(u)).arrayBuffer()); console.log('full bytes',b2.length, 'prefix match', b.slice(0,200).equals(b2.slice(0,200)));
})();
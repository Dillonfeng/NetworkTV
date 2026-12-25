/* JavaScript Document by iqilu xiaocong*/

//Document ready
function __clear(timer){
    clearTimeout(timer);
    clearInterval(timer);
    return null;
};

function __attach_event(evt, callback) {
    if (window.addEventListener) {
        window.addEventListener(evt, callback, false); 
    } else if (window.attachEvent) {
        window.attachEvent("on" + evt, callback);
    }
}

function __domReady(f) {
    // 假如 DOM 已经加载，马上执行函数
    if (__domReady.done) return f();
    // 假如我们已经增加了一个函数
    if (__domReady.timer) {
        // 把它加入待执行函数清单中
        __domReady.ready.push(f);
    } else {
        // 为页面加载完毕绑定一个事件，
        // 以防它最先完成。使用addEvent(该函数见下一章)。
        __attach_event("load", __isDOMReady);
        // 初始化待执行函数的数组
        __domReady.ready = [f];
        // 尽可能快地检查DOM是否已可用
        __domReady.timer = setInterval(__isDOMReady, 100);
    }
}
function __isDOMReady() {
    // 如果我们能判断出DOM已可用，忽略
    if (__domReady.done) return false;
    // 检查若干函数和元素是否可用
    if (document && document.getElementsByTagName && document.getElementById && document.body) {
        // 如果可用，我们可以停止检查
        __clear(__domReady.timer);
        __domReady.timer = null;
        // 执行所有正等待的函数
        for ( var i = 0; i < __domReady.ready.length; i++ ) {
            __domReady.ready[i]();
        }
        // 记录我们在此已经完成
        __domReady.ready = null;
        __domReady.done = true;
    }
}


// 页面加载完成后使用
/* code

__domReady(function() {   
	//qlPicListWidth() 
});

*/

//列表切换 tab切换
function  lxtab_zh(num,tid,bid,tol) {
		for (var id=1;id<=tol;id++){
			if(id==num){
					if(document.getElementById(tid+id)){
						document.getElementById(tid+id).className="now";
					}
					if(document.getElementById(bid+id)){
						document.getElementById(bid+id).style.display="block";
					}
				}
				else{
					if(document.getElementById(tid+id)){	
						document.getElementById(tid+id).className="";
					}
					if(document.getElementById(bid+id)){	
						document.getElementById(bid+id).style.display="none";
					}
				}
			}
}

//教育切换 tab切换
function  jytab_zh(num,tid,bid,tol) {
	
		for (var id=1;id<=tol;id++){
			if(id==num){
					if(document.getElementById(tid+id)){
						document.getElementById(tid+id).className="now";
					}
					if(document.getElementById(tid+"m"+id)){
						document.getElementById(tid+"m"+id).style.display="";
					}
					if(document.getElementById(bid+id)){
						document.getElementById(bid+id).style.display="block";
					}
				}
				else{
					if(document.getElementById(tid+id)){	
						document.getElementById(tid+id).className="";
					}
					if(document.getElementById(tid+"m"+id)){
						document.getElementById(tid+"m"+id).style.display="none";
					}
					if(document.getElementById(bid+id)){	
						document.getElementById(bid+id).style.display="none";
					}
				}
			}
}

// 问题筛选
function qllxwtsxb(){
	var ddid = "lxwtsxlb";
	//alert(document.getElementById(ddid));
	if(document.getElementById(ddid)){
		document.getElementById(ddid).style.display = "block";
	}	
}
// 关闭问题筛选
function qllxwtsxn(){
	var ddid = "lxwtsxlb";
	if(document.getElementById(ddid)){
		document.getElementById(ddid).style.display = "none";
	}	
}

//显示关闭下拉框
function  s_show_hide_on(a,b){
	var f = new s_show_hide(a,b);
	if(a){
		a.onmousemove = function(){f._show()};
	}
	if(b){
		b.onmousemove = function(){f._show()};
		b.onmouseout = function(){f._hide()};
	}	
}

function s_show_hide(a,b){
	this._show = function(){if(b){b.style.display = "block";}};
	this._hide = function(){if(b){b.style.display = "none";}};		
}

// JavaScript Document by xiaicong & feng


var $id = function (id) 
{
	return document.getElementById(id);
}


//导航切换
function  tab_nav(num) {
	for (var id=1; id<=16;id++){
		if(id==num){
				if($id("tab_nav"+id)){
					$id("tab_nav"+id).style.display="block";
				}
			}
			else{
					if($id("tab_nav"+id)){
						$id("tab_nav"+id).style.display="none";
					}
				}		
		}
}

//城市台导航切换
function  tab_pdnav(num,le){
	for (var id=1; id<=le;id++){
		if(id==num){
				if($id("tab_nav"+id)){
					$id("tab_nav"+id).style.display="block";
				}
		}else{
			if($id("tab_nav"+id)){
				$id("tab_nav"+id).style.display="none";
			}
		}		
	}
}



//主持人 tab切换
function  tab_zh(num,tid,bid,tol) {
	for (var id=1;id<=tol;id++){		
		if(id==num){
			if($id(tid+id)){
				$id(tid+id).className="fw700";
			}
			if($id(bid+id)){
				$id(bid+id).style.display="block";
			}
		}else{
			if($id(tid+id)){
				$id(tid+id).className="fw300";
			}
			if($id(bid+id)){
				$id(bid+id).style.display="none";
			}
		}
	}
}

//齐鲁网首页微薄微评切换
function _WpWbQh(num){
	for(var i=1; i<=2 ; i++){
		if(i==num){
			if(document.getElementById('qlibt'+i)){
				document.getElementById('qlibt'+i).className = 'qlibt01';
			}
			if(document.getElementById('lbqhbod'+i)){
				document.getElementById('lbqhbod'+i).style.display = "";
			}
		}else{
			if(document.getElementById('qlibt'+i)){
				document.getElementById('qlibt'+i).className = 'qlibt02';
			}
			if(document.getElementById('lbqhbod'+i)){
				document.getElementById('lbqhbod'+i).style.display = "none";
			}
		}
	}
}

//齐鲁网首页页脚table 切换
function _footTabLink(num){
	for(var i=1; i<=7 ; i++){
			var cls =(i==num ? 'mainli01' : 'mainli02');	
			var disn =(i==num ? 'block' : 'none');
		if(document.getElementById('a_'+i)){
			document.getElementById('a_'+i).className = cls;
		}
		if(document.getElementById('c1_'+i)){
			document.getElementById('c1_'+i).style.display = disn;	
		}
	}
}


//评论,推荐切换
function tab_qh(idt,idd){
	/*
	var zt=$id(idt).className;
	if(zt==idt){
		if($id(idt)){
			$id(idt).className=idt+"no";
		}
		if($id(idd)){
			$id(idd).className=idd;
		}
	}
	else{
		if($id(idt)){
			$id(idt).className=idt;
		}
		if($id(idd)){
			$id(idd).className=idd+"no" ;
		}
	}
	*/
}

//视频滚动
function Vod(j)
{
	var a = $id("hdleibiao");
  	if(a == null || a.getElementsByTagName("span") == null) return false;	
	for(var i=1;i<=a.getElementsByTagName("span").length;i++)
	{
		if(i==j)
		{   
			if($id("hdleibiao"+i)){
				$id("hdleibiao"+i).className="ihdleibiao ihdleibiaonow";
			}
			if($id("hdtupian"+i)){
				$id("hdtupian"+i).style.display="block";
			}
		}
		else
		{
			if($id("hdleibiao"+i)){
				$id("hdleibiao"+i).className="ihdleibiao";
			}
			if($id("hdtupian"+i)){
				$id("hdtupian"+i).style.display="none";
			}
		}
	}
}

//评论推荐
function Vod_paike(j)
{
	var a = $id("dbtuijian");  
	for(var i=1;i<=a.getElementsByTagName("span").length;i++)
	{	
		if($id("dbtj"+i)){
			//if(!$id("dbtj"+i).className)
				//continue;
			if(i==j)
			{
				$id("dbtj"+i).className="dbtjnow";
			}
			else
			{
				$id("dbtj"+i).className="";
			}
		}
	}
}


//滚动条

jQuery.fn.setScroll = function(_scroll,_scroll_up,_scroll_down,_scroll_bar){
    this.each(function(){
        var _bar_margin = 3;
        //create scroll dom
        var _scroll_control = jQuery('<div class="scroll_zone">').width(_scroll.width).css({'position':'absolute','float':'none',margin:0,padding:0}).css('background','url('+_scroll.img+')');
        var _scroll_control_up = jQuery('<img class="scroll_down">').attr('src',_scroll_up.img).width(_scroll.width).css({'z-index':'1000','position':'absolute', 'top':'0','float':'none',margin:0,padding:0});
        var _scroll_control_down = jQuery('<img class="scroll_down">').attr('src',_scroll_down.img).width(_scroll.width).css({'z-index':'1000','position':'absolute', 'bottom':'0','float':'none',margin:0,padding:0});
        var _scroll_control_bar =  jQuery('<img class="scroll_bar">').attr('src',_scroll_bar.img).width(_scroll.width).css({'z-index':'1500','position':'absolute','float':'none',margin:0,padding:0,height:_scroll_bar.height+'px'}).css('top',_scroll_up.height+_bar_margin+'px');
 
        _scroll_control.append(_scroll_control_up);
        _scroll_control.append(_scroll_control_bar);
        _scroll_control.append(_scroll_control_down);
 
        var _oheight = jQuery(this).css('height').substring(0,jQuery(this).css('height').indexOf('px'));
        var _owidth = jQuery(this).width();
        var _ocontent = jQuery(this).html();
 
        if(jQuery(this).attr('scrollHeight')<=_oheight) return;
 
        var _content_zone = jQuery('<div>').html(_ocontent).css({ width:_owidth-10+'px',height:_oheight+'px',overflow:'hidden','float':'none',margin:0,padding:0});
 
        jQuery(this).css({'overflow':'hidden'});
        jQuery(this).empty().append(_content_zone).css({position:'relative'}).append(_scroll_control.css({left:_owidth-_scroll.width+'px',top:'0',height:_oheight+'px',margin:0,padding:0}));
 
        //register drag event
        jQuery(this).find('.scroll_bar')
        .mousedown(
            function(){
                jQuery(document).mousemove(
                    function(e){
                      var _content = _content_zone.get(0);
                      var lastProgress = _scroll_control_bar.attr('progress');
                      _scroll_control_bar.attr('progress',e.pageY);
                      var nowProgress = _scroll_control_bar.css('top');
                      nowProgress = nowProgress.substring(0,nowProgress.indexOf('px'));
                      nowProgress = Number(nowProgress) + Number(e.pageY-lastProgress);
                      var preProgress = nowProgress/(_oheight-_scroll_up.height-_scroll_down.height-_scroll_bar.height-(2*_bar_margin));
                      _content.scrollTop = ((_content.scrollHeight - _content.offsetHeight) * preProgress);
                      if(nowProgress<(_scroll_up.height+_bar_margin) || nowProgress > (_oheight-(_scroll_down.height+_scroll_bar.height+_bar_margin))) return false;
                      try{_scroll_control_bar.css('top',nowProgress+'px');}catch(e){}
                      return false;
                    }
                );
                return false;
            }
        )
        .mouseout(
            function(){
                jQuery(document).mouseup(
                    function(){
                        jQuery(document).unbind('mousemove');
                     }
                )
            }
        )
 
    }); 
}


//copy

function dqurl(){
	  return window.location;
	}

var copytoclip=1;
function copyToClipboard(theField,isalert) {		
	var tempval=document.getElementById(theField);		
	if (navigator.appVersion.match(/\bMSIE\b/)){
		tempval.select();		
		if (copytoclip==1){
			therange=tempval.createTextRange();
			therange.execCommand("Copy");
			if(isalert!=false)alert("复制成功。现在您可以粘贴（Ctrl+v）到Blog 或BBS中,或者发送给QQ/MSN好友了。");
		}
		return;
	}else{
		alert("您使用的浏览器不支持此复制功能，请使用Ctrl+C或鼠标右键。");
		tempval.select();		
	}
}

//分享
function fxceng(onid,bt){
	var xsq = "fenxiangk"; //要显示的区块ID
	var xsbt = "fxkdt"; //要显示的标题ID
	var xsnr = "fenxiangkbod"; //要内容盒子ID
    var neirong = $id(onid).innerHTML;
	if($id(xsq)){
		$id(xsq).style.display="block";
	}
	if($id(xsbt)){
		$id(xsbt).innerHTML = bt;
	}
	if($id(xsnr)){
		$id(xsnr).innerHTML = neirong;	
	}
	
}
function fxcengoff(){
	if($id("fenxiangk")){
		$id("fenxiangk").style.display="none";
	}
	if($id("dbbofangqi")){
		$id("dbbofangqi").style.display="block";
	}
}
	
	
//收藏
function addBookmark(title,url) {
	if (window.sidebar) { 
		window.sidebar.addPanel(title, url,""); 
	} else if( document.all ) {
		window.external.AddFavorite( url, title);
	} else if( window.opera && window.print ) {
		return true;
	}
}

//详细信息展开收起

	 function xZhankai(onid,offid){
		 	if($id(onid)){
				$id(onid).style.display = "none";
			}
			if($id(offid)){
				$id(offid).style.display = "inline";
			}

		 }
		 
//栏目最新最热显示

function  lmQh(num) {
	for (var id=1; id<=4;id++){
		if(id==num){
			if(num==1){
				$id("fyBq").style.display="block";
				$id("qhNext").style.display="block";
				}else{
					$id("fyBq").style.display="none";
				    $id("qhNext").style.display="none";
					}
			$id("jmzhanshi"+id).style.display="block";
			$id("lmQhBt"+id).className="jmlbtitle4";
			}
			else{
				$id("jmzhanshi"+id).style.display="none";
			$id("lmQhBt"+id).className="";
				}		
		}
}


//开关灯
function kaiGuanDeng(bgid,niuid){
	var text=$id(niuid).title;
	if(text == "开灯"){
		if($id(bgid)){
			$id(bgid).style.display="none";
			$id(bgid).style.opacity=0.6;
		}
		if($id(niuid)){
			$id(niuid).title="光灯";
			$id(niuid).className="";
		}
	}else{
		if($id(bgid)){
			$id(bgid).style.display="block";
			$id(bgid).style.opacity=0.6;
			$id(bgid).style.height=document.body.clientHeight+"px";
		}
		if($id(niuid)){
			$id(niuid).title="开灯";
			$id(niuid).className="kaidniu";
		}
	}
}

/*弹出层*/
var TINY={};

function T$(i){return document.getElementById(i)}

TINY.box=function(){
	var p,m,b,fn,ic,iu,iw,ih,ia,f=0;
	return{
		show:function(c,u,w,h,a,t){
			if(!f){
				p=document.createElement('div'); p.id='tinybox';
				m=document.createElement('div'); m.id='tinymask';
				b=document.createElement('div'); b.id='tinycontent';
				document.body.appendChild(m); document.body.appendChild(p); p.appendChild(b);
				m.onclick=TINY.box.hide; window.onresize=TINY.box.resize; f=1
			}
			if(!a&&!u){
				p.style.width=w?w+'px':'auto'; p.style.height=h?h+'px':'auto';
				p.style.backgroundImage='none'; b.innerHTML=c
			}else{
				b.style.display='none'; p.style.width=p.style.height='100px'
			}
			this.mask();
			ic=c; iu=u; iw=w; ih=h; ia=a; this.alpha(m,1,10,3);
			if(t){setTimeout(function(){TINY.box.hide()},1000*t)}
		},
		fill:function(c,u,w,h,a){
			if(u){
				p.style.backgroundImage='';
				var x=window.XMLHttpRequest?new XMLHttpRequest():new ActiveXObject('Microsoft.XMLHTTP');
				x.onreadystatechange=function(){
					if(x.readyState==4&&x.status==200){TINY.box.psh(x.responseText,w,h,a)}
				};
				x.open('GET',c,1); x.send(null)
			}else{
				this.psh(c,w,h,a)
			}
		},
		psh:function(c,w,h,a){
			if(a){
				if(!w||!h){
					var x=p.style.width, y=p.style.height; b.innerHTML=c;
					p.style.width=w?w+'px':''; p.style.height=h?h+'px':'';
					b.style.display='';
					w=parseInt(b.offsetWidth); h=parseInt(b.offsetHeight);
					b.style.display='none'; p.style.width=x; p.style.height=y;
				}else{
					b.innerHTML=c
				}
				this.size(p,w,h,4)
			}else{
				p.style.backgroundImage='none'
			}
		},
		hide:function(){
			TINY.box.alpha(p,-1,0,5)
		},
		resize:function(){
			TINY.box.pos(); TINY.box.mask()
		},
		mask:function(){
			m.style.height=TINY.page.theight()+'px';
			m.style.width=''; m.style.width=TINY.page.twidth()+'px'
		},
		pos:function(){
			var t=(TINY.page.height()/2)-(p.offsetHeight/2); t=t<10?10:t;
			p.style.top=(t+TINY.page.top())+'px';
			p.style.left=(TINY.page.width()/2)-(p.offsetWidth/2)+'px'
		},
		alpha:function(e,d,a,s){
			clearInterval(e.ai);
			if(d==1){
				e.style.opacity=0; e.style.filter='alpha(opacity=0)';
				e.style.display='block'; this.pos()
			}
			e.ai=setInterval(function(){TINY.box.twalpha(e,a,d,s)},20)
		},
		twalpha:function(e,a,d,s){
			var o=Math.round(e.style.opacity*100);
			if(o==a){
				clearInterval(e.ai);
				if(d==-1){
					e.style.display='none';
					e==p?TINY.box.alpha(m,-1,0,3):b.innerHTML=p.style.backgroundImage=''
				}else{
					e==m?this.alpha(p,1,100,5):TINY.box.fill(ic,iu,iw,ih,ia)
				}
			}else{
				var n=o+Math.ceil(Math.abs(a-o)/s)*d;
				e.style.opacity=n/100; e.style.filter='alpha(opacity='+n+')'
			}
		},
		size:function(e,w,h,s){
			e=typeof e=='object'?e:T$(e); clearInterval(e.si);
			var ow=e.offsetWidth, oh=e.offsetHeight,
			wo=ow-parseInt(e.style.width), ho=oh-parseInt(e.style.height);
			var wd=ow-wo>w?-1:1, hd=(oh-ho>h)?-1:1;
			e.si=setInterval(function(){TINY.box.twsize(e,w,wo,wd,h,ho,hd,s)},20)
		},
		twsize:function(e,w,wo,wd,h,ho,hd,s){
			var ow=e.offsetWidth-wo, oh=e.offsetHeight-ho;
			if(ow==w&&oh==h){
				clearInterval(e.si); p.style.backgroundImage='none'; b.style.display='block'
			}else{
				if(ow!=w){e.style.width=ow+(Math.ceil(Math.abs(w-ow)/s)*wd)+'px'}
				if(oh!=h){e.style.height=oh+(Math.ceil(Math.abs(h-oh)/s)*hd)+'px'}
				this.pos()
			}
		}
	}
}();

TINY.page=function(){
	return{
		top:function(){return document.body.scrollTop||document.documentElement.scrollTop},
		width:function(){return self.innerWidth||document.documentElement.clientWidth},
		height:function(){return self.innerHeight||document.documentElement.clientHeight},
		theight:function(){
			var d=document, b=d.body, e=d.documentElement;
			return Math.max(Math.max(b.scrollHeight,e.scrollHeight),Math.max(b.clientHeight,e.clientHeight))
		},
		twidth:function(){
			var d=document, b=d.body, e=d.documentElement;
			return Math.max(Math.max(b.scrollWidth,e.scrollWidth),Math.max(b.clientWidth,e.clientWidth))
		}
	}
}();


//幻灯图片
function hd(){}
hd.prototype={
	simg:'',bimg:'',info2:'',dis:'',undis:'',fl:'',autoStart:0,n:0,x:new Array(),name:'',
	init:function(p1,p2,p3,p4,p5,p6,p7){
		this.simg = p1;
		this.bimg = p2;
		this.info2 = p3;
		this.dis = p4;
		this.undis = p5;
		this.fl = p6;
		this.x = this.getNames(this.getid(this.simg),"a");
		this.name = p7;
		this.setAuto();
	},
	getid:function(o){ return (typeof o == "object")?o:document.getElementById(o);},
	getNames:function(obj,tij)
	{
		var plist = this.getid(obj).getElementsByTagName(tij);
		/*var rlist = new Array();
		for(i=0;i<plist.length; ++i){if(plist[i].getAttribute("name") == name){rlist[rlist.length] = plist[i];}}*/
		return plist;
	},

	fiterplay:function (obj,num,t,c1,c2)
	{
		var fitlist = this.getNames(obj,t);
		for(i=0;i<fitlist.length;++i)
		{
			if(i == num)
			{
				fitlist[i].className = c1;
			}
			else
			{
				fitlist[i].className = c2;
			}
		}
	},
	play:function(obj,num)
	{
		var s = this.getid(this.simg);
		var i = this.getid(this.info2);
		var b = this.getid(this.bimg);
		try	
		{
			with(b)
			{
				
				filters[0].Apply();	
				this.fiterplay(b,num,"a",this.dis,this.undis);	
				this.fiterplay(s,num,"a","",this.fl);
				this.fiterplay(i,num,"p",this.dis,this.undis);
				filters[0].play();
			}
		}
		catch(e)
		{
				this.fiterplay(b,num,"a",this.dis,this.undis);
				this.fiterplay(s,num,"a","",this.fl);	
				this.fiterplay(i,num,"p",this.dis,this.undis);
		}
	},
	clearAuto:function() {clearInterval(this.autoStart);},
	setAuto:function(){this.autoStart=setInterval(this.name+".auto()", 3000);},
	auto:function(){
		this.n++;
		if(this.n>(this.x.length-1))
		{ 
			this.n = 0;
			//obj.clearAuto();
		 }
		this.play(this.x[this.n],this.n);
}
}

var hd1 = new hd();

//
var $xcid = function (id) 
{	if(document.getElementById(id)){
		return document.getElementById(id);
	}else{
		return ;
	}
}
//17城切换
function  citytab_nav(num){
	for (var id=1; id<=17;id++){
		if(id==num){
			$xcid("igcitytit"+id).className = "qiluxwchnow";
			$xcid("igcity"+id).style.display="block";
			}
			else{
				$xcid("igcitytit"+id).className = "";
				$xcid("igcity"+id).style.display="none";
				}		
		}
}

//显示时间
function _qllyntme(){
	var nowtt = new Date();
		nowtt = nowtt.getFullYear()+"年"+(nowtt.getMonth()+1)+"月"+nowtt.getDate()+"日"+"<span>"+nowtt.getHours()+":"+nowtt.getMinutes()+"</span>";
		if(document.getElementById("qllvtime")){
			document.getElementById("qllvtime").innerHTML = nowtt;		
		}
}


/*
*tab 切换函数
*tabid = 切换按钮ID
*tabname = 切换按钮子元素TAGName
*bodid = 切换内容ID
*bodname = 切换内容子元素TAGName
*shijian = 是否绑定事件,默认绑定onmouseover/onclick/onmousemove :参数:
*/

function _ntabqh(tabid,tabname,bodid,bodname,shijian,counter){
	this.shijian = shijian || 0;
	this.counter = counter || 0;
	var tabi,bodhtml;
	if(document.getElementById(tabid)){
		tabi = document.getElementById(tabid).getElementsByTagName(tabname);
	}else{return ;}
	if(document.getElementById(tabid)){
		bodhtml = document.getElementById(bodid).getElementsByTagName(bodname);
	}else{return ;}
	for(var i=0; i<tabi.length;i++){
		if(tabi[i]&&bodhtml[i]){
			tabi[i].bod = bodhtml[i];
			tabi[i].leng = tabi.length;
			tabi[i].few = i;
			var fuhs = function(){qh_newhd(this,this.counter);}; //执行函数
			if(shijian == "onmouseover"){
				tabi[i].onmouseover = fuhs;
			}else if(shijian == "onclick"){
				tabi[i].onclick = fuhs;
			}else if(shijian == "onmousemove"){
				tabi[i].onmousemove = fuhs;
			}else{
				tabi[i].onmouseover = fuhs;	
			}
		}
	}
}

/*
*运行切换,tab 与bod区域
*需要先运行一次_ntabqh()
*num = 传递值可以是切换子元素的this 或序列号(从0开始);
* counter = 计数器变量名. 如果传递的是序列号 (可选) 必须同时传递counter 否则不会给序列号赋值.
* qhbod
*/
function qh_newhd(num,counter,qhbod){
	this.counter = counter || 0;
	this.qhbod = qhbod || 0;
	//alert(this.counter);
	//alert(typeof(num));
	//alert(num);
	if(this.qhbod){
		num = this.qhbod[num];
	}
	
	if(num.tagName){
		var parN = num.parentNode.getElementsByTagName(num.tagName.toLowerCase());
	}else{return ;}
	//alert(num.tagName);
	//var bodparN = num.bod.parentNode.getElementsByTagName(num.bod.tagName.toLowerCase());
	//alert(num.bod.innerHTML)
	for(var i = 0; i<num.leng;i++){
		if(i == num.few){
			if(parN[i]){
				parN[i].className = "now";	
			}
			if(num.bod){
				//alert(num.few+"<br />"+parN[i].bod.style.display);
				parN[i].bod.style.display = "block";	
			}
			if(this.counter){
				window[this.counter] = i;
			}
		}else{
			if(parN[i]){
				parN[i].className = "";	
			}
			if(num.bod){
				parN[i].bod.style.display = "none";	
			}
		}
	}
}

/*
*自运行幻灯
*listbod tab 区的一个切换子元素
*counter 计数器变量名
*/
function _autoplay(listbod,counter){
	if(listbod.tagName){
		this.numfu = listbod.parentNode.getElementsByTagName(listbod.tagName.toLowerCase());
	}
	if(window[counter] < this.numfu.length - 1 &&this.numfu.length>1){
		window[counter]++;		
	}else {
		window[counter] = 0	;
	}
	qh_newhd(this.numfu[window[counter]],counter);
	//alert(window[counter]);
}


/*齐鲁网首页tab 切换*/
function channel_tab(num){
  for(var id = 0;id<=22;id++)
  {
   if(id==num)
   {
    document.getElementById("qh_con"+id).style.display="block";
    document.getElementById("mynav"+id).className="nav_on";
   }
   else
   {
    document.getElementById("qh_con"+id).style.display="none";
    document.getElementById("mynav"+id).className="";
   }
  }
 }
 
function qiehuan(n)
{ 
	for(i=0;i<=8;i++){ 
		if(n==i) 
		{ 
			document.getElementById(i).className = "on";
			document.getElementById("p"+i).style.display = "block"; 
		} 
		else{ 
			document.getElementById(i).className = "out";
			document.getElementById("p"+i).style.display = "none";  
		} 
	} 
}

function userBrowser(){
	var browserName=navigator.userAgent.toLowerCase();
	if(/msie/i.test(browserName) && !/opera/.test(browserName)){
		return "IE";
	}else if(/firefox/i.test(browserName)){
		return "Firefox";
	}else if(/chrome/i.test(browserName) && /webkit/i.test(browserName) && /mozilla/i.test(browserName)){
		return "Chrome";
	}else if(/android/i.test(browserName)){
		return "android";		
	}else if(/opera/i.test(browserName)){
		return "Opera";
	}else if(/iphone|ipad|ipod/i.test(browserName)){
		return "iphone";
	}else if(/webkit/i.test(browserName) &&!(/chrome/i.test(browserName) && /webkit/i.test(browserName) && /mozilla/i.test(browserName))){
		return "Safari";
	}else{
		return "unKnow";
	}
}

try{
	if(window.location.toString().indexOf("pref=padindex") != -1 || window.location.toString().indexOf("http://v.iqilu.com") < 0 || window.location.toString().indexOf("http://v.iqilu.com/radio") >= 0 ){
		
	}else{
		if(/AppleWebKit.*Mobile/i.test(navigator.userAgent) || (/MIDP|SymbianOS|NOKIA|SAMSUNG|LG|NEC|TCL|Alcatel|BIRD|DBTEL|Dopod|PHILIPS|HAIER|LENOVO|MOT-|Nokia|SonyEricsson|SIE-|Amoi|ZTE/.test(navigator.userAgent))){  
		  if(window.location.href.indexOf("?mobile")<0){
			try{
				if(/Android|Windows Phone|webOS|iPhone|iPod|BlackBerry/i.test(navigator.userAgent)){
					window.location.href=window.location.href.replace("v.iqilu.com","m.iqilu.com/vms");
				}else if(/iPad/i.test(navigator.userAgent)){
					//window.location.href=window.location.href.replace("v.iqilu.com","m.iqilu.com/vms");
				}else{
					window.location.href=window.location.href.replace("v.iqilu.com","m.iqilu.com/vms");
				}
			}catch(e){}
		}
		}
	}
}catch(e){
	
}

$(function(){
	var oMeta = document.createElement('meta');
	oMeta.content = 'width=device-width, user-scalable=no, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0';
	oMeta.name = 'viewport';
	document.getElementsByTagName('head')[0].appendChild(oMeta);
})
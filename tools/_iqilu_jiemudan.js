// JavaScript Document
/*JavaScript Document
* Title 直播节目单数据
* Date :2011.05.20 by xiaocong
* Modify:2011.07.21 by xiaocong (修订时间显示取前三后三数据)
* Version: v.iqilu.com 1.01
* JSON Support: Weng guo qi;
* Need foreign keys: http://asi.iqilu.com/js/application.js && Jquery;
*/
/*
var vmsbus_url = "http://**.**.**.90:8080/vmsbus/JSONReceiver";
var qljsonapp = {
	zbJmd:function(cId,Date){
		var url = vmsbus_url,
		var data = {method:ListChActWDate, parameter:{Id:Id,Score:score,}},
		var cache = false,
		var dataType="json",
		var success = function(data) {
			alert:(ok);
		}
	}
}
*/

var datenow = "";
var begnowtm = ""; //当前时间戳;
var _tadayProTotal = 0;	//当天节目总数
var _dqjmlistd = 0; //当前播放节目序列号
var _bcGap = 0;		//服务器与客户端时间差距
var jmndbegitime = new Array();	//节目表单各节目二维数组[开始时间,结束时间]
var currentid = -1; // 点击节目单星期几
//var jmndenditime = new Array(); //节目表单各节目结束时间
/*
if(_isTady){
	_bcGap = 0;		//服务器与客户端时间差距
}
*/
function ISL_GoUp(){
	let index = document.getElementsByClassName("zbjmddaymnow");
	var element = document.getElementsByClassName("zbjmddaymnow")[0];
	            var nextSibling = element.previousSibling;
				if(nextSibling) nextSibling.onclick();
}
function ISL_StopUp(){
	
}
function ISL_GoDown(){
	let index = document.getElementsByClassName("zbjmddaymnow");
	var element = document.getElementsByClassName("zbjmddaymnow")[0];
	            var nextSibling = element.nextSibling;
				if(nextSibling) nextSibling.onclick();
}


function ISL_StopDown(){
	
}

//直播节单函数
function zblbApp(pid,cid){
	var partId = pid;
	var chanId = cid;
	app.getChannels (partId,APPtest);	
}
//获取节目列表
var bflbsj = "";
function zbjmd(cid,ptime,i){
	if(isNaN(i)){
		i = currentid; // 第一次执行，使用默认值-1
	} else {
		currentid = i;
	}
	
	if (ptime == ""){
		//为空则默认取服务器时间   490行用到
		//alert('===');
		bagapi.getPrograms (cid,'', writePrograms);
		bflbsj = 0;
	}else{	
		//alert('=+++==');	
		bagapi.getPrograms(cid,ptime,writePrograms);
		var anniutime = ptime.split('-');
		bflbsj = new Date(anniutime[0],anniutime[1]-1,anniutime[2]).getTime()/1000;
		//alert(ptime);
		//alert(anniutime);
		//alert(new Dtddtime(bflbsj).yymmdd()+','+new Dtddtime(bflbsj).workdayt()+','+anniutime[0]+','+anniutime[1]+','+anniutime[2])
	}
}
//直播频道节目单回调函数
// 2023.11.03 徐同凯修改  （增加了,params）
function writePrograms(data,params){
	// console.log("a---",params)
	//console.log(data);
    //document.getElementById("footer").innerHTML = data.value.list[2].begintime+","+data.value.list[2].endtime+","+data.value.now;
    var zbjmdlbktId  = "zbjmdlbktit"; //直播节目单时间
    var zbjmdlbkthtml = "";
    var qlzbjmdId = "zbjmdlb"; //直播节目单div id
    var qlzbjmdhtml = "";
    //var pdname = "pdname"; //频道名隐藏id
    var pdname = _pdName;
    qlzbjmdhtml += "<ul>"
    if(data.code == 1){
        // 取得节目单成功
        var now = data.value.now;  // 服务器当前时间
		begnowtm = data.value.now;
		if (bflbsj == 0){
			bflbsj = now;	
		}
		isTady(now,bflbsj); //更改当前显示列表
		//alert(bflbsj);
		if(_isTady){
			_tadayProTotal = data.value.list.length;	//当天节目总数
		}
		if(_isTady){
			_bcGap = (new Date().getTime()/1000) - now;		//服务器与客户端时间差距
			//alert(_bcGap);
			//alert(((new Date().getTime()/1000) - _bcGap) == now); 
		}
        //if(now){ //测试数据,等成功取消换下一行,
        if(data.value.list.length>=0){
			// 2023.11.03 徐同凯修改 let  todayDate = new Date().setHours(0,0,0,0);
			//                     let  paramsDate = new Date(params.date).setHours(0,0,0,0);
			
			let  todayDate = new Date().setHours(0,0,0,0);
			let  paramsDate = new Date(params.date).setHours(0,0,0,0);
			//节目列表为空
            var qttime = data.value.list.length==0 ?  bflbsj : data.value.list[0].endtime;	
            //var qttime = now
            //var qttime = data.value.list[2].begintime;
            //alert (qttime);
            var jmdriqi = new Dtddtime(qttime);
			//var fwqrq = new Dtddtime(now);
            //alert (jmdriqi.yymmdd());
            zbjmdlbkthtml += "<span class='zblbtitsp1'>" + pdname + "节目单</span>";
            //zbjmdlbkthtml += "<span class='zblbtitsp2'>节目单</span>";
            //zbjmdlbkthtml += "<span class='zblbtitsp3'>" +jmdriqi.yymmdd()+ "</span>";
            zbjmdlbkthtml += "<span class='zblbtitsp4'>" + jmdriqi.yymmdd() + "星期"+jmdriqi.workdayt()+"</span>";
			if(data.value.list.length==0){
				qlzbjmdhtml += "播放列表暂时为空";
			}else{
				for(var i=0;i<data.value.list.length;i++){
					jmndbegitime[i] = new Array(data.value.list[i].begintime,data.value.list[i].endtime);
					var id = data.value.list[i].id; // 节目ID
					//alert(data.value.list[i].name); 
					var name = data.value.list[i].name.toString().replace(/(^[\s\u3000]*)|([\s\u3000]*$)/g,""); // 节目名称 处理前后全角半角的空格
					var begintime = data.value.list[i].begintime;  // 开始时间
					var endtime = data.value.list[i].endtime;  // 结束时间
					
					// 2023.11.03 徐同凯修改  （判断改为了todayDate==paramsDate &&now >= begintime&& now <= endtime || !params.date&&now >= begintime&& now <= endtime）
					if(todayDate==paramsDate &&now >= begintime&&now <= endtime|| !params.date&&now >= begintime&& now <= endtime){
						qlzbjmdhtml += "<li class='now'>";
						if(_isTady){
							_dqjmlistd = i; //当前播放节目序列
						}
					}else{
						qlzbjmdhtml += "<li>";	
					}
					qlzbjmdhtml += "<span class='zbjmdlbsp1'>"+ ntime(6,begintime) + "</span>";
					qlzbjmdhtml += "<span class='zbjmdlbsp2'>"+ name + "</span>";
					qlzbjmdhtml += "<span style='display:none;' class='begintime'>"+ begintime + "</span>";
					qlzbjmdhtml += "<span style='display:none;' class='endtime'>"+ endtime + "</span>";
					
					// 2023.11.03 徐同凯修改  （判断改为了todayDate==paramsDate &&now >= begintime&& now <= endtime || !params.date&&now >= begintime&& now <= endtime）
					if(todayDate==paramsDate &&now >= begintime&& now <= endtime || !params.date&&now >= begintime&& now <= endtime){
						qlzbjmdhtml += "<span  class='zbjmdlbsp3'>"+"正在播出..."+"</span>";
						// console.log("aaaaaaaa---",data,now,begintime,endtime,now>=begintime,now<=endtime)
						 nownavTxt(name,pdname)
					}else{
						qlzbjmdhtml += "<span  class='zbjmdlbsp3'>"+""+"</span>";
					}
					qlzbjmdhtml += "</li>";
				}
			}
        }else{
            //var qttime = 130578075;
            var qttime = now;       
            //alert("节目列表为空?时间没有嘛?");
            qlzbjmdhtml += "节目列表输出不成功,请刷新再试";
            //zbjmdlbkthtml += "节目列表输出不成功,请刷新再试"
        }
        //alert(qttime)
        zblb_zlb(qttime); //输出周列表 传时间戳值
    }else{
        // 取得节目单失败
        qlzbjmdhtml += "节目列表取出失败";
        zbjmdlbkthtml += "时间取出失败";
    }
    qlzbjmdhtml += "</ul>";
	//alert(qlzbjmdhtml);
	//alert(zbjmdlbkthtml);
    if(document.getElementById(zbjmdlbktId)){
        //alert (zbjmdlbkthtml);
        document.getElementById(zbjmdlbktId).innerHTML = zbjmdlbkthtml;
    }else{
        //alert("zbjmdlbktId 找不到");
    }
    if(document.getElementById(qlzbjmdId)){
        //alert (qlzbjmdhtml);
        document.getElementById(qlzbjmdId).innerHTML = qlzbjmdhtml;
		_zbjmdscrolltop(); //向上滚动
		//bofang_jiemu();
    }else{
        //alert("zbjmdlb 找不到");
    } 
}

//获取频道节目列表
function cstzbjmd(cid,ptime){
	if (ptime == ""){//为空则默认取服务器时间
		bagapi.getPrograms (cid,'',cstZbLb);
	}else{		
		bagapi.getPrograms (cid,ptime,cstZbLb);
	}	
}

//城市台直播频道节目单回调函数
function cstZbLb(data){
	var qlzbjmdId = "zzzbbody"; //直播节目单div id
	var qlzbjmdhtml = "";
	var pdzbUrl = "#"; //频道直播地址
	if(document.getElementById(pdzbUrl)){
		pdzbUrl = document.getElementById(pdzbUrl).value;
	}
	qlzbjmdhtml += ""
	if(data.code == 1){
		// 取得节目单成功
		var now = data.value.now;  // 服务器当前时间
		//alert(now);
		//if(now){ //测试数据,等成功取消换下一行,
		if(data.value.list.length>0){//节目列表不为空
			var qttime = data.value.list[0].endtime;
			var jmdriqi = new Dtddtime(qttime);
			//alert (jmdriqi.yymmdd());
			var begi = 0;
			/* 当前时间取值
			for(i=0;i<data.value.list.length;i++){
				//alert(data.value.list[i].begintime<=now&&data.value.list[i].endtime>now);
				if(now >= data.value.list[i].begintime&&now<data.value.list[i].endtime){
					begi =i;
					break;
				}
			}
			*/
			//alert(data.value.list.length);
			for(i=begi;i<begi+15&&i<data.value.list.length;i++){				
				var id = data.value.list[i].id;// 节目ID 
				var name = data.value.list[i].name; // 节目名称
				var begintime = data.value.list[i].begintime;  // 开始时间
				var endtime = data.value.list[i].endtime;  // 结束时间
				var zbjmclass = "zzzbp1";
				if(now >= data.value.list[i].begintime&&now<data.value.list[i].endtime){
					begi =i;
					break;
				}
				/*
				if(i==begi){
					zbjmclass = "zzzbp1";	
				}*/
				if(now >= data.value.list[i].begintime&&now<data.value.list[i].endtime){
					if(i>0 && (i%2) == 1 ){
					zbjmclass = "zzzbp2 zzzbp1";		
					}else{
					zbjmclass = "zzzbp1";
					}		
				}else if((i-begi)%2 == 1){
					zbjmclass = "zzzbp2";
				}else{
					zbjmclass = "zzzbp3";
				}
				qlzbjmdhtml += "<p class='"+zbjmclass+"'><a href='"+pdzbUrl+"'>"+ntime(6,begintime)+"<span>"+name+"</span></a></p>";
			}
			//alert(qlzbjmdhtml)
		}else{
			//var qttime = 130578075;
			var qttime = now;		
			//alert("节目列表为空?时间没有嘛?");
			qlzbjmdhtml += "节目列表取出失败";
		}
		//alert(qttime)
	
	}else{
		// 取得节目单失败
		qlzbjmdhtml += "节目列表取出失败";
	}
	//alert(qlzbjmdId);
	if(document.getElementById(qlzbjmdId)){
		//alert (qlzbjmdhtml);
		document.getElementById(qlzbjmdId).innerHTML = qlzbjmdhtml;
	}else{
		//alert("zbjmdlb 找不到");
	}	
}



//直播频道回调函数
function APPtest(data){
	if(data.code = 1){
		//datenow = new Dtddtime(data.value.now);
		var dqsjc = data.value.now;
		zblb_zlb(dqsjc); //输出周列表 传时间戳值
		//alert(datenow.workday);	
		//document.write(datenow.workday);
		//app. getPrograms (id,date,callback)
	}else{

		//alert("回调函数错误");
	}
}

//电台主页预告正在直播回调函数
/* 需要在调用页面是定义全局变量:
* _dtzy_zhibo_id = 正在直播节目区Id
* _dtzy_yugao_id = 节目预告区Id
* _dtzy_zhibo_url = 直播频道链接地址
*
*/

function dtzywritePrograms (data){
	var str1 = "";
	var str2 = "";
	var _dtzy_zhibo_id = _dtzy_zhibo_id || "zhibo"; //如果页面未定义则默认
	var _dtzy_yugao_id = _dtzy_yugao_id || "yugao"; //如果页面未定义则默认
	var _dtzy_zhibo_url = _dtzy_zhibo_url || "http://v.iqilu.com/" ; //如果页面未定义则默认
	if(data.code == 1){
		// 取得节目单成功
		var now = data.value.now;  // 服务器当前时间
		for(i=0;i<data.value.list.length;i++){
			var id = data.value.list[i].id; // 节目ID 
			var name = data.value.list[i].name; // 节目名称
			var begintime = data.value.list[i].begintime;  // 开始时间
			var endtime = data.value.list[i].endtime;  // 结束时间
			if(now>=begintime && now<=endtime){
				str1="<a href='" + _dtzy_zhibo_url + "target='_blank'>" + name + "</a>";
			}
			tmptime = new Date(begintime*1000);
			tmptime = jiaLing(tmptime.getHours()) + ':' + jiaLing(tmptime.getMinutes());
			str2 += '<li><span>'+tmptime+'</span>'+name+'</li>'
		}
		if(document.getElementById(_dtzy_zhibo_id)){ //输出正在直播节目
			document.getElementById(_dtzy_zhibo_id).innerHTML = str1;
		}
		if(document.getElementById(_dtzy_yugao_id)){//输出节目预告
			document.getElementById(_dtzy_yugao_id).innerHTML = str2;
		}
	}
	else{
		// 取得节目单失败
	}
}


// 时间戳处理函数
function Dtddtime(timesjc){
	this.sjc = timesjc;
	this.time = new Date(this.sjc*1000); //转换时间戳成日期
	this.workday = this.time.getDay();   //星期几
	//this.workdayt = workdaytxt(this.workday); //星期几的中文
	//this.hhmmss = "";
	this.month = this.time.getMonth();
}
Dtddtime.prototype ={
	td:function(){
			return this.time.getDay(); //当前日 20
		},
	workdayt:function(){
			return workdaytxt(this.workday); //当前星期 中文
		},
	hhmm:function(){
			return ntime(6,this.time); // 时间 hh:mm
		},
	yymmdd:function(){
			return ntime(2,this.time); //时间yy:mm:dd 2011-10-20
		},
	mm:function(){
			return jiaLing(this.time.getMonth()+1); //当前月 02
		},
	dd:function(){
			return this.time.getDate(); //当前日 20
		},
	yyyy:function(){
		return this.time.getFullYear();
		}
}
//d = new Dtddtime();
//输出星期几
function workdaytxt(num){
	var weekday = new Array(7);
	weekday[0] = "日";
	weekday[1] = "一";
	weekday[2] = "二";
	weekday[3] = "三";
	weekday[4] = "四";
	weekday[5] = "五";
	weekday[6] = "六";
	return (weekday[num]);
}

//输出几月
function monthtxt(num){
	var month = new Array(12);
	month[0] = "一";
	month[1] = "二";
	month[2] = "三";
	month[3] = "四";
	month[4] = "五";
	month[5] = "六";
	month[6] = "七";
	month[7] = "八";
	month[8] = "九";
	month[9] = "十";
	month[10] = "十一";
	month[11] = "十二";
	month[12] = "";
	return (month[num]);
}

//时间格式化函数
function ntime(num,hosdate){
	var myDate = hosdate;
	if (myDate>0000000001&&myDate<=9999999999){
		myDate = new Date(myDate*1000);
		}
	if (myDate>9999999999&&myDate<9999999999999){
		myDate = new Date(myDate);
		}

	//var myDate = new Date(); //客户端时间
	/*容错函数,如果依赖时间做排序 需要注意!需要注意! 需要注意! 业务逻辑可能会被打乱*/
	if (myDate) {
		myDate.getYear(); //获取当前年份 2007
	}else{
		myDate = new Date();
	}
	
	var Yf = myDate.getFullYear(); //获取完整的年份 2007
	var M = myDate.getMonth(); //获取当前月份(0-11,0代表1月) 1
	var Mf = jiaLing(myDate.getMonth()+1); //获取当前月份(0-11,0代表1月) 01
	var D = myDate.getDate(); //获取当前日(1-31) 20
	var Df = jiaLing(myDate.getDate()); //获取当前日(1-31) 20
	myDate.getDay(); //获取当前星期X(0-6,0代表星期天) 4
	myDate.getTime(); //获取当前时间(从1970.1.1开始的毫秒数)
	var H = myDate.getHours(); //获取当前小时数(0-23)
	var Hf = jiaLing(myDate.getHours()); //获取当前小时数(0-23)
	var I = myDate.getMinutes(); //获取当前分钟数(0-59)
	var If = jiaLing(myDate.getMinutes()); //获取当前分钟数(0-59)
	var S = myDate.getSeconds(); //获取当前秒数(0-59)
	var Sf = jiaLing(myDate.getSeconds()); //获取当前秒数(0-59)
	var ssf = myDate.getMilliseconds(); //获取当前毫秒数(0-999)
	myDate.toLocaleDateString(); //获取当前日期
	myDate.toLocaleString(); //获取日期与时间
	var mytime=myDate.toLocaleTimeString(); //获取当前时间
	switch(num){
		case 1:
			itime = (String(Yf)+'.'+String(Mf)+'.'+String(Df));  //YYYY.MM.DD
			break;
		case 2:
			itime = String(Yf)+"-"+String(Mf)+"-"+String(Df); //YY-YY-MM-DD
			break; 
		case 3:
			itime = myDate; //YYYYMMDDHHIISS
			break; 
		case 4:
			itime = String(Hf)+"-"+String(If)+"-"+String(Sf); //HH-II-SS
			break;
		case 5:
			itime = String(Hf)+":"+String(If)+":"+String(Sf); //HH:II:SS
			break;
		case 6:
		itime = String(Hf)+":"+String(If); //HH:II
		break; 
		default:
			//alert("错误时间格式")
			break; 
	}
	//1 = (String(Yf)+String(Mf)+String(Df)+String(Hf)+String(If)+String(Sf));  //YYYYMMDDHHIISS
	return  itime;
}

function settab_zzjs(name,num,n){
 for(i=1;i<=n;i++){
  var menu=document.getElementById(name+i);
  var con=document.getElementById(name+"_"+"zzjs"+i);
  menu.className=(i==num?"zbjmddaymnow":"zbjmddaym");
 }
}

//时间格式处理成双位
function jiaLing(num){
	if(num<10&&num>=0){
		num =String(0)+num;//加0
	}
	return num;
}

//输出一周
function zblb_zlb(nowtime){
	var dqsjc = nowtime;
	var zbzlbhtmlid = "List1";
	var zbzlbhtmlid_1 = "List2";
	var prevweekid = "prevweek"; //前天显示id
	var nextweekid = "nextweek"; //前天显示id
	var dnow = new Dtddtime(nowtime);//转换时间戳成时间
	var inow = dnow.time.getDay(); //星期几(0-6)
	switch(inow){
		case 0:
			begday = 6; 
			break;
		case 1:
			begday = 0;
			break;
		case 2:
			begday = 1;
			break;
		case 3:
			begday = 2;
			break;
		case 4:
			begday = 3;
			break;
		case 5:
			begday = 4;
			break;
		case 6:
			begday = 5;
			break;
		default:
			//获取错误
			begday = 0;
	}
	//var begsjc = (dqsjc-(begday*60*60*24)); //计算本周一 时间戳 取当前一周列表;
	var begsjc = (begnowtm-(3*60*60*24)); //取当前时间 前3天,后3天数据;
	var dnowh = new Dtddtime(begsjc); // 当前时间戳;
	//alert (dnowh.workdayt());
	var wday = new Array(7);//创建周数组;
	//var dnow = "";
	var zbzlbhtml= "";
	var pdCid = livedata['id'] || _pdCid;// 隐含的频道id;
	var nextday,prevday;
	//alert(dnowh.yymmdd());
	// 2023.11.03 徐同凯改为循环出来四个
	for(i=0;i<=4;i++){
		var sjc = 0;
		sjc = (begsjc + (i*60*60*24));
		wday[i] = new Dtddtime(sjc);
		if(wday[i].workday == inow && currentid == -1){
			//zbzlbhtml += "<div class='zbjmddaymnow' onclick='javascript:zbjmd("+pdCid+",\""+wday[i].yymmdd()+"\");' title='"+ wday[i].yymmdd() +"节目单' >";
			zbzlbhtml += "<div class='zbjmddaymnow' id='zzjs"+(i+1)+"' onclick='javascript:zbjmd("+pdCid+",\""+wday[i].yymmdd()+"\", "+ i +");'  title='"+ wday[i].yymmdd() +"节目单' >";
			var nowlistday = wday[i].yymmdd().split('-');
			prevday = (i == 0 ? 0 : 1);
			nextday = (i == 6 ? 0 : 1);
		}else{
			//zbzlbhtml += "<div class='zbjmddaym' onclick='javascript:zbjmd("+pdCid+",\""+wday[i].yymmdd()+"\");'  title='"+ wday[i].yymmdd() +"节目单' >" ;
			//zbzlbhtml += "<div class='zbjmddaym' onclick='javascript:zbjmd("+pdCid+",\""+wday[i].yymmdd()+"\");'  title='"+ wday[i].yymmdd() +"节目单' >" ;
			zbzlbhtml += "<div class='"+ (currentid==i ? "zbjmddaymnow":"zbjmddaym") +"' id='zzjs"+(i+1)+"' onclick='javascript:zbjmd("+pdCid+",\""+wday[i].yymmdd()+"\", "+ i +");' title='"+ wday[i].yymmdd() +"节目单' >";
		}
		//zbzlbhtml += "<p class='zbjmddaymp1'>" + monthtxt(wday[i].month) + "月</p>" ;
		//zbzlbhtml += "<p class='zbjmddaymp2'>" + wday[i].dd() + "</p>";
		//zbzlbhtml += "<p class='zbjmddaymp3'>星期" + wday[i].workdayt() + "</p>";
		zbzlbhtml += "<p class='zbjmddaymp1'>" + wday[i].yymmdd();
		zbzlbhtml += "<br /><span class='zbjmddaymp2'>星期" + wday[i].workdayt() + "</span></p>";
		zbzlbhtml += "</div>";
	}
	//alert(zbzlbhtml);
	if(document.getElementById(zbzlbhtmlid)){
		document.getElementById(zbzlbhtmlid).innerHTML = zbzlbhtml;
		document.getElementById(zbzlbhtmlid_1).innerHTML = zbzlbhtml;
	}
	if(document.getElementById(prevweekid) && prevday){
		prevday = Number(nowlistday[0]) + "-" + jiaLing( Number(nowlistday[1]) ) + "-" + jiaLing( Number(nowlistday[2]) - 1 );
		document.getElementById(prevweekid).onclick = function(){zbjmd(pdCid,prevday);};
	}
	if(document.getElementById(nextweekid) && nextday){
		nextday = Number(nowlistday[0]) + "-" + jiaLing( Number(nowlistday[1]) ) + "-" + jiaLing( Number(nowlistday[2]) + 1 );
		document.getElementById(nextweekid).onclick = function(){zbjmd(pdCid,nextday);};
	}
	
}


//判断当前显示列表是否当天
var _isTady = true;
var _isTadyNum = -1;
function isTady(td,ft){
		//alert(td + "====" + ft);
		new Date(td*1000).getDate() == new Date(ft*1000).getDate() ? _isTady = true : _isTady = false;
		_isTadyNum = new Date(td*1000).getDate();
		//alert(_isTady);
		//alert(_isTady+"="+new Date(td*1000).getDate()+","+ft+"="+new Date(ft*1000).getDate());
}

//节目自动切换
function bofang_jiemu(){
	//alert(_isTady);
	//document.getElementById("zbjmdlbktit").innerHTML += _dqjmlistd+","+_tadayProTotal;
	if(!_isTady) return ; //如果为假则返回
	if(!(document.getElementById("zbjmdlb"))){return ;} // 如果没有列表则退出
	if(_tadayProTotal<= 0){return ;}// 如果节目单没有则退出;
	//alert(_dqjmlistd+","+_tadayProTotal);
	for(var i = _dqjmlistd; i<_tadayProTotal;i++){
		var nowdate = new Date().getTime()/1000 - _bcGap;
		if((new Date(nowdate*1000).getDate() - _isTadyNum) == 1){//如果相差一天则刷新直播单;
			zbjmd(_pdCid,"");
			return ;
		}
		if( nowdate >= jmndbegitime[i][0] && nowdate < jmndbegitime[i][1] && i != _dqjmlistd ){
			var zbjmdzzbf = document.getElementById("zbjmdlb").getElementsByTagName("ul")[0].getElementsByTagName("li")[i];
			zbjmdzzbf.className = "now" ;
			zbjmdzzbf.getElementsByTagName("span")[2].innerHTML = "正在播出...";
			nownavTxt(zbjmdzzbf.getElementsByTagName("span")[1].innerHTML);
			_dqjmlistd  = i;
			_zbjmdscrolltop(); //向上滚动
			//alert(document.getElementById("zbjmdlb").scrollTop = "60");
			//alert(zbjmdzzbf.className);
			for(var gi = 0; gi < _tadayProTotal ; gi++){
				//alert(_dqjmlistd +","+ gi +","+ _tadayProTotal);
				if(gi != Number(_dqjmlistd)){
					zbjmdzzbf = document.getElementById("zbjmdlb").getElementsByTagName("ul")[0].getElementsByTagName("li")[gi];				
					zbjmdzzbf.className = "";
					zbjmdzzbf.getElementsByTagName("span")[2].innerHTML = "";
				}
			}
		}
	}
}

function nownavTxt(progname,pdname){
	this.progname = progname;
	this.pdname = pdname || _pdName;
	var nowplay = "nowplay"; //页面当前播放提示id
	var nowplayhtml = ""; //页面当前播放提示id
	nowplayhtml = "正在播放:" + this.pdname + "《" + this.progname + "》";
	if(document.getElementById(nowplay)){
		document.getElementById(nowplay).innerHTML = nowplayhtml; //输出面包屑
	}	
}

//当前节目保持显示
function _zbjmdscrolltop(){
	if(!_isTady) return ; //如果为假则返回
	var zhibobiaodan = document.getElementById("zbjmdlb");
	var zbjmdzihe = 0;
	//var _dqjmlistd = 32;
	for(var i = 0; i < _dqjmlistd ; i++){
		zbjmdzihe += zhibobiaodan.getElementsByTagName("ul")[0].getElementsByTagName("li")[_dqjmlistd].offsetHeight;
	}
	if(zbjmdzihe>zhibobiaodan.offsetHeight){
		var jianshu = zbjmdzihe - zhibobiaodan.offsetHeight;
		if(jianshu>0&&(zhibobiaodan.getElementsByTagName("ul")[0].scrollHeight-zbjmdzihe)<=zhibobiaodan.offsetHeight&&jianshu<=zhibobiaodan.offsetHeight){ //如果不足两屏则直接跳转到最顶部
			//alert(jianshu+","+(zhibobiaodan.getElementsByTagName("ul")[0].scrollHeight-zbjmdzihe));
			zhibobiaodan.scrollTop = zhibobiaodan.getElementsByTagName("ul")[0].scrollHeight - zhibobiaodan.offsetHeight;
			/*document.getElementById("zbjmdlb").getElementsByTagName("ul")[0].getElementsByTagName("li")[_dqjmlistd].getElementsByTagName("span")[2].innerHTML = zhibobiaodan.getElementsByTagName("ul")[0].scrollHeight+"--"+jianshu;*/
		}else{//如果超过两屏则播放项跳转到中间
			zhibobiaodan.scrollTop = jianshu+(zhibobiaodan.offsetHeight/2);
/*document.getElementById("zbjmdlb").getElementsByTagName("ul")[0].getElementsByTagName("li")[_dqjmlistd].getElementsByTagName("span")[2].innerHTML = zhibobiaodan.getElementsByTagName("ul")[0].scrollHeight+","+zhibobiaodan.scrollTop+","+jianshu;*/
		}
	}
}

//30秒执行检测时间是否更新;
$(document).ready(function(){
	if($("#zbjmdlb")){
		setInterval("bofang_jiemu()",1000*30);
	}
})

//滚动频道列表
$(document).ready(function(){
	//alert('====');
	var $cur = 1; //初始化显示的版面
    var $i= 1; //每版显示数
    var $len = $('.frbox>ul>li').length; //计算列表总长度(个数)
	//alert ($len);
    var $pagecount = Math.ceil($len /$i/3); //计算展示版面数量
   	var $showbox = $('.frbox');
    var $w = $('.zblbpdqhniupd').width(); //取得展示区外围宽度
    var $pre = $('#pre');
    var $next = $('#next');
	//var pp = $('#zbpdlb').children('a');
	var dqpdidl = 0;
	for(i=0;i<$len;i++){
		if(document.getElementById('pdnum'+i)){
			 if (document.getElementById('pdnum'+i).title == _pdCid){
				 //$('#pdnum'+i).addClass('now');
				 document.getElementById('pdnum'+i).className = 'now';
				 //alert('#pdnum'+i);
				 dqpdidl = Math.ceil(($('#pdnum'+i).index()+1)/3);
				 //alert(dqpdidl)
				 break ;
			 }		 		
		}
	}
	var pdlink = "zbqhlbid";
	if(document.getElementById(pdlink) && document.getElementById(pdlink).getElementsByTagName("a")){
		var ___leng	= document.getElementById(pdlink).getElementsByTagName("a");
		for(i=0;i<___leng.length;i++){
			 //alert(___leng[i].id + " :"+ _pdCid);
			 if (Number(___leng[i].id) == Number(_pdCid)){
				 //$('#pdnum'+i).addClass('now');
				
				 ___leng[i].className = 'now';
				 //alert('#pdnum'+i);
				 //dqpdidl = Math.ceil(($('#pdnum'+i).index()+1)/3);
				 //alert(dqpdidl)
				 break ;
			 }
		}
	}
	
	
	
	$cur = dqpdidl;
	//alert(dqpdidl);
	for(i=0;(i<dqpdidl-1)&&(i<=$pagecount-1);i++){
			$showbox.animate({
				left: '-=' + $w
			}, 600); //改变left值,切换显示版面
			//$cur++; //版面数累加
			//alert($cur);
			//alert($w)
	}

    //向前滚动
	$pre.click(function () {
		if (!$showbox.is(':animated')) {  //判断展示区是否动画
			if ($cur == 1) {//在第一个版面时,再向前滚动无动作        
			}
			else {
					$showbox.animate({
					left: '+=' + $w
					}, 600);
					 //改变left值,切换显示版面
					$cur--; //版面累减 
					//alert($pagecount+',nest')
			}
		}
	});
    //向后滚动
	$next.click(function () {
		if (!$showbox.is(':animated')) { //判断展示区是否动画 
			if ($cur >= $pagecount) { 
			//alert(1) //在最后一个版面时,再向后滚动无动作       
			}else{
				
				$showbox.animate({
					left: '-=' + $w
				}, 600); //改变left值,切换显示版面
				 //版面数累加
				//alert ($cur++);
				$cur++;
			}		
		}
	});
});


//直播页滑动显示直播频道列表
var x__timeout = 500;    //定时器
var x__closetimer = 0; //定时后执行函数
var x__ddmenuitem = 0; //存储执行函数
function x__openbox(tid,did){
	x__cbox();
	x__jsddm_canceltimer();
	$("#"+did).show();
	$("#"+tid).addClass("now");
}
function x__cbox(){
	//关闭函数
	//jsddm_canceltimer();
	$("#zbqhlbid > dd").hide();
	$("#zbqhlbid > dt").removeClass("now");
}
function x__jsddm_timer(){
	x__closetimer = window.setTimeout(x__cbox,x__timeout);
}
function x__jsddm_canceltimer(){
	if(x__closetimer){
		window.clearTimeout(x__closetimer);
		x__closetimer = null;
	}
}

/*播放器居中关掉直播列表*/
function x__closelist(){
	$("#zbplaybox").addClass("centplay");
}
function x__openlist(){
	$("#zbplaybox").removeClass("centplay");
}
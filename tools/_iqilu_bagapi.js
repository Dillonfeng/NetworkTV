var bagapi ={
	config:{
		appurl:"https://module.iqilu.com/",
		//vmsurl:"http://vms.bagcms.com/",
		commentid:1
	},
	/*
	获取直播节目单
		@必 channelID 直播频道id  22
		@选 date 节目单日期  2013-02-12
		@必 callback 回调函数  function callback(data){}
		
		return callback(data)
	*/
	getPrograms:function(channelID,date,callback){
		/*取直播*/
		var dateformat=/^[1-2]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[0-1])$/;
		if(dateformat.test(date)||date==''){
			console.log("------------",date,callback)
			var data = {
				channelID:channelID||0,
				date:date || ""
			}
			this.system.httprequest(this.config.appurl+"media/apis/main/getprograms",data,callback,date);
		}else{
			callback({code:-1,value:''});
		};
	},
	/*
		获取pv
		@必 aid 内容id  22000
		@必 callback 回调函数  function callback(data){}
		@选 m 模型 (默认取值 video) article
		return callback(data)
	*/
	getPv:function(aid,callback,m){
		var m = m || "video";
		/*取pv*/
		var data = {
			m:m,
			aid:aid || ""
		}
		this.system.httprequest(this.config.appurl+"stat/main/getpvs",data,callback);
	},
	/*获取评论*/
	getComment:function(id,page,callback){
		var data = {
			page: page || 1,
			commentid: this.config.commentid,
			aid:id
		}
		this.system.httprequest(this.config.appurl+"comment/main/lists",data,callback);
	},
	/*获取评论*/
	getCateComment:function(id,page,callback){
		var data = {
			page: page || 1,
			commentid: this.config.commentid,
			cid:id
		}
		this.system.httprequest(this.config.appurl+"comment/main/lists",data,callback);
	},
	/*提交评论*/
	doCateComment:function (id,content,ishide,callback){
		var username='';
		if(!ishide){
			var userinfo=this.system.getuserinfo();
			username = userinfo.account
		}
		var data = {
			commentid: this.config.commentid,
			cid:id,
			content:content,
			username:username
		}
		this.system.httprequest(this.config.appurl+"comment/main/save",data,callback);
	},
	doComment:function(id,content,ishide,callback){
		var username='';
		if(!ishide){
			var userinfo=this.system.getuserinfo();
			username = userinfo.account
		}
		var data = {
			commentid: this.config.commentid,
			aid:id,
			content:content,
			username:username
		}
		this.system.httprequest(this.config.appurl+"comment/main/save",data,callback)
	},
	/*系统函数*/
	system:{
		/*发起ajax 请求 默认GET 方式发起
			@必 interface ajax 完整请求地址
			@必 data 数组{} 提交数据
			@必 callback  function callback(data){}
			
			return callback(data)
			
			@选 syscallback function callback(jsonpdata,callback){} 预处理系统函数
			
			return syscallback(jsonpdata,callback){callback(data)}
			
		*/
		httprequest:function(interface,data,callback,syscallback){
			var url = interface;
			$.ajax({
				type:"GET",
				url:url,
				dataType:"jsonp",
				jsonp:"jsonpcallback",
				data:data,
				success:function(json){ 
					if(typeof(syscallback)=="function"&&typeof(callback)=="function"){
						syscallback(json,callback);
					}else if(typeof(callback)=="function"){
						// 2023.11.03 徐同凯修改  （增加了,data）
						callback(json,data);
					}
				}
			});
		},
		/*取asi的数据获取用户*/
		getuserinfo:function (){
			var userinfo={uid:0,account:'',passport:''};
			var cookie=$.cookie('PASSPORTUSERINFO');
			if(cookie!=null&&cookie.length>0){
				var cookieArray=cookie.split('<||>');
				var numexp=/\d+/;
				if(typeof(cookieArray[0])!='undefined'&&numexp.test(cookieArray[0])){
					userinfo={
						uid:cookieArray[0],
						account:cookieArray[1],
						passport:cookieArray[2]
					}
				}
			}
			return userinfo;
		}
	}
}

$(function(){
	var oMeta = document.createElement('meta');
	oMeta.content = 'width=device-width, user-scalable=no, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0';
	oMeta.name = 'viewport';
	document.getElementsByTagName('head')[0].appendChild(oMeta);
});
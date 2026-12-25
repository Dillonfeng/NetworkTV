$(function(){
    var changeIndex = 1;
    var page;
    var all = $('#tabdiv3').find('.zhubo').length;
    if(all <= 6){
        page = 1;
        $('.bloglist').hide();
    }else{
        page = Math.floor(all/6);
        page++;
    }
    $('.change').click(function(){
        $('#tabdiv3').find('.host-wrapper').hide().eq(changeIndex).fadeIn(300);
        changeIndex++;
        if (changeIndex == page) {
            changeIndex = 0;
        };
        return false;
    });
});
console.log('start');const{app}=require('electron');app.whenReady().then(()=>{console.log('ready');app.quit();});

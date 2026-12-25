const fs=require('fs');const p=__dirname+'/zb.log';fs.writeFileSync(p,'a');
const {app,BrowserWindow}=require('electron');
app.whenReady().then(async()=>{const w=new BrowserWindow({show:true});w.loadURL('https://example.com');await new Promise(r=>setTimeout(r,5000));fs.appendFileSync(p,' loaded');app.quit()});

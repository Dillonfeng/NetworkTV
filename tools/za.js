require('fs').writeFileSync(__dirname+'/za.log','hi');
const { app, BrowserWindow, session } = require('electron');
app.whenReady().then(()=>{require('fs').appendFileSync(__dirname+'/za.log',' ready');app.quit()});

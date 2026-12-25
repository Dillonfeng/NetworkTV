const { app, BrowserWindow, session } = require('electron');
console.log('x', typeof session);
app.whenReady().then(()=>{console.log('y');app.quit()});

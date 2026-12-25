const fs = require('fs');
const path = require('path');
const LOG = path.join(__dirname, '_probe4.log');
function log(s) { try { fs.appendFileSync(LOG, s + '\n'); } catch (e) {} }
try { fs.writeFileSync(LOG, ''); } catch (e) {}

const { app, BrowserWindow, session } = require('electron');
const { app } = require("electron");
app.whenReady().then(()=>{app.quit()});

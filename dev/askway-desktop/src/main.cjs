'use strict';
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeServiceUrl, servicePartition, checkService, createLocalProxy } = require('./connection.cjs');
const override = process.env.ASKWAY_DESKTOP_DATA_DIR;
if (override && !path.isAbsolute(override)) throw new Error('ASKWAY_DESKTOP_DATA_DIR must be an absolute path.');
const dataDir = override || path.join(app.getPath('appData'), 'AskWayDesktop');
for (const folder of ['','sessions','temp','logs','crashes']) fs.mkdirSync(path.join(dataDir, folder), { recursive:true });
app.setPath('userData', dataDir);
app.setPath('sessionData', path.join(dataDir, 'sessions'));
app.setPath('temp', path.join(dataDir, 'temp'));
app.setPath('crashDumps', path.join(dataDir, 'crashes'));
app.setAppLogsPath(path.join(dataDir, 'logs'));
// Each persistent partition keeps its own HTTP cache beneath sessionData.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('disable-crash-reporter');
const configPath = path.join(dataDir, 'connection.json');
let config = { serviceUrl:null, port:0 };
try { const stored = JSON.parse(fs.readFileSync(configPath, 'utf8')); config = { serviceUrl:stored.serviceUrl ? normalizeServiceUrl(stored.serviceUrl) : null, port:Number.isInteger(stored.port) && stored.port > 1024 && stored.port < 65536 ? stored.port : 0 }; } catch { /* First launch or invalid local settings. */ }
let mainWindow, settingsWindow, localProxy, origin, switching = false;
const smoke = process.argv.includes('--smoke-test');
const hiddenVerification = process.env.ASKWAY_DESKTOP_VERIFY_HIDDEN === '1';
if (smoke && process.env.ASKWAY_SMOKE_SERVICE_URL) config.serviceUrl = normalizeServiceUrl(process.env.ASKWAY_SMOKE_SERVICE_URL);
function saveConfig(value = config) { const pending = configPath + '.next'; fs.writeFileSync(pending, JSON.stringify(value, null, 2)); fs.renameSync(pending, configPath); }
function info() { return { desktop:true, version:app.getVersion(), serviceUrl:config.serviceUrl, dataDirectory:dataDir }; }
function trusted(event) {
  const sender = event.sender;
  const frame = event.senderFrame;
  if (!frame || frame !== sender.mainFrame) throw new Error('此操作只能从问途窗口发起。');
  if (settingsWindow && sender === settingsWindow.webContents && frame.url.startsWith('file:')) return 'settings';
  if (mainWindow && sender === mainWindow.webContents && new URL(frame.url).origin === origin) return 'main';
  throw new Error('不允许从此页面调用桌面功能。');
}
function secureWindow(window, allowedOrigin) {
  window.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action:'deny' }; });
  window.webContents.on('will-navigate', (event, target) => { if (!allowedOrigin || new URL(target).origin !== allowedOrigin) { event.preventDefault(); openExternal(target); } });
  window.webContents.on('will-attach-webview', event => event.preventDefault());
}
async function openExternal(value) {
  let url;
  try { url = new URL(value); } catch { return; }
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password) return;
  if (smoke) return;
  const parent = BrowserWindow.getFocusedWindow();
  const result = await dialog.showMessageBox(parent || undefined, { type:'question', title:'打开外部网页', message:'将在默认浏览器中打开此链接', detail:url.origin + url.pathname, buttons:['取消','打开网页'], defaultId:0, cancelId:0 });
  if (result.response === 1) await shell.openExternal(url.href);
}
function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) { settingsWindow.show(); settingsWindow.focus(); return; }
  settingsWindow = new BrowserWindow({ width:650,height:700,minWidth:500,minHeight:560,title:'问途 · 服务连接',backgroundColor:'#faf9f6',icon:path.join(__dirname,'icon.png'),show:!smoke&&!hiddenVerification,autoHideMenuBar:true,
    webPreferences:{ preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,partition:'settings' } });
  secureWindow(settingsWindow, null);
  settingsWindow.on('closed', () => { settingsWindow = null; });
  settingsWindow.loadFile(path.join(__dirname,'settings.html'));
}
async function openProduct() {
  const partition = servicePartition(config.serviceUrl);
  const productSession = session.fromPartition(partition);
  productSession.setPermissionRequestHandler(async (contents, permission, callback) => {
    if (permission !== 'geolocation' || contents !== mainWindow?.webContents) { callback(false); return; }
    const result = await dialog.showMessageBox(mainWindow, { type:'question', title:'使用当前位置', message:'允许问途在当前窗口使用你的位置？', detail:'用于地图定位与设置路线点。可随时在应用中停止定位。', buttons:['暂不允许','允许'], defaultId:0,cancelId:0 });
    callback(result.response === 1);
  });
  const window = new BrowserWindow({ width:1440,height:960,minWidth:860,minHeight:620,title:'问途 AskWay',backgroundColor:'#faf9f6',icon:path.join(__dirname,'icon.png'),show:!smoke&&!hiddenVerification,
    webPreferences:{ preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,partition } });
  mainWindow = window;
  secureWindow(window, origin);
  window.on('closed', () => { if (mainWindow === window) mainWindow = null; });
  await window.loadURL(origin);
  return window;
}
ipcMain.handle('askway:info', event => { trusted(event); return info(); });
ipcMain.handle('askway:check', (event, value) => { trusted(event); return checkService(value); });
ipcMain.handle('askway:settings', event => { trusted(event); openSettings(); });
ipcMain.handle('askway:connect', async (event, value) => {
  if (trusted(event) !== 'settings') throw new Error('请在服务连接窗口修改地址。');
  const checked = await checkService(value);
  if (!checked.ok) return checked;
  if (checked.serviceUrl === origin) return {ok:false,message:'服务地址不能指向桌面客户端自身。'};
  if (mainWindow && config.serviceUrl !== checked.serviceUrl) {
    const confirm = await dialog.showMessageBox(settingsWindow, { type:'warning',title:'切换服务电脑',message:'切换服务会重新打开问途',detail:'请先保存当前路线。未保存的路线结果可能丢失；不同服务的登录与本地草稿分别保留，不能自动同步。',buttons:['先不切换','切换服务'],defaultId:0,cancelId:0 });
    if (confirm.response !== 1) return {ok:false,message:'已保留当前服务和页面。请完成保存后再切换。'};
  }
  if (mainWindow && config.serviceUrl === checked.serviceUrl) { settingsWindow.close(); mainWindow.focus(); return checked; }
  switching = true;
  try {
    const nextConfig = { ...config, serviceUrl: checked.serviceUrl };
    // Persist first. A disk failure must leave the active service and window intact.
    saveConfig(nextConfig);
    if (mainWindow) mainWindow.destroy();
    config = nextConfig;
    localProxy.setService(config.serviceUrl);
    await openProduct();
    if (settingsWindow) settingsWindow.close();
  } finally { switching = false; }
  return checked;
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const window = mainWindow || settingsWindow; if (window) { if(window.isMinimized())window.restore(); window.focus(); } });
  app.whenReady().then(async () => {
    localProxy = createLocalProxy({ webRoot:path.join(__dirname,'..','web'), serviceUrl:config.serviceUrl });
    try { const listening = await localProxy.start(config.port); origin = listening.origin; config.port = listening.port; saveConfig(); }
    catch { dialog.showErrorBox('问途无法启动','客户端本地端口被占用。请关闭其它问途窗口后重试；不要关闭服务电脑的后端。'); app.quit(); return; }
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label:'问途',submenu:[{label:'服务连接…',click:openSettings},{label:'关于问途',click:() => dialog.showMessageBox({type:'info',title:'关于问途',message:'问途 AskWay '+app.getVersion(),detail:'局域网客户端。安装新版前关闭应用，再运行新安装包。卸载保留本地连接与会话数据；服务电脑的数据由维护者备份。'})},{type:'separator'},{role:'quit',label:'退出'}]},
      {label:'编辑',submenu:[{role:'undo',label:'撤销'},{role:'redo',label:'重做'},{type:'separator'},{role:'cut',label:'剪切'},{role:'copy',label:'复制'},{role:'paste',label:'粘贴'},{role:'selectAll',label:'全选'}]},
      {label:'视图',submenu:[{role:'resetZoom',label:'原始大小'},{role:'zoomIn',label:'放大'},{role:'zoomOut',label:'缩小'},{role:'togglefullscreen',label:'全屏'}]}
    ]));
    if(config.serviceUrl) await openProduct(); else openSettings();
    if(smoke) {
      try {
        const window = mainWindow || settingsWindow;
        await new Promise(resolve=>setTimeout(resolve,1200));
        const facts = await window.webContents.executeJavaScript(`({title:document.title,text:document.body.innerText.slice(0,500),bridge:typeof window.askwayDesktop?.info==='function',nodeDisabled:typeof require==='undefined',width:innerWidth,height:innerHeight})`);
        const snapshot = await window.capturePage();
        fs.writeFileSync(path.join(dataDir,'smoke.png'), snapshot.toPNG());
        fs.writeFileSync(path.join(dataDir,'smoke.json'), JSON.stringify({ok:facts.bridge&&facts.nodeDisabled,...facts,info:info(),origin},null,2));
        app.exit(facts.bridge&&facts.nodeDisabled?0:1);
      } catch(error) { fs.writeFileSync(path.join(dataDir,'smoke.json'),JSON.stringify({ok:false,error:String(error)})); app.exit(1); }
    }
  }).catch(error => { fs.writeFileSync(path.join(dataDir,'logs','startup-error.log'),String(error)); app.quit(); });
}
app.on('window-all-closed',()=>{if(!switching)app.quit();});
app.on('before-quit',()=>{if(localProxy)localProxy.server.close();});





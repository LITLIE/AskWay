import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {pathToFileURL} from 'node:url';
import {root,server,prepare} from './environment.mjs';
prepare();
const {appConfig}=await import(pathToFileURL(path.join(server,'dist/config.js')));
const port=appConfig.port;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be between 1 and 65535.');
await new Promise((resolve,reject)=>{const probe=net.createServer();probe.once('error',()=>reject(Error('Port '+port+' is already used; no second server was started.')));probe.listen(port,'0.0.0.0',()=>probe.close(resolve));});
const dbFile=path.resolve(server,appConfig.dbPath);
const fresh=!fs.existsSync(dbFile);
const {initDatabase,closeDatabase}=await import(pathToFileURL(path.join(server,'dist/db/index.js')));
if(fresh){const {runSeed}=await import(pathToFileURL(path.join(server,'dist/db/seed.js')));runSeed();console.log('First start: new database, 20 reference places and 3 editorial articles. No default accounts.');}
else initDatabase();
const {createApp}=await import(pathToFileURL(path.join(server,'dist/app.js')));
const listener=createApp().listen(port,'0.0.0.0',()=>{
 console.log('AskWay server 0.5.0. Keep this window open. Ctrl+C stops this server.');
 console.log('This PC: http://127.0.0.1:'+port+'/api/health');
 for(const values of Object.values(os.networkInterfaces()))for(const item of values||[])if(item.family==='IPv4'&&!item.internal&&!item.address.startsWith('169.254.'))console.log('LAN candidate: http://'+item.address+':'+port);
 console.log('Choose the Wi-Fi/Ethernet IPv4 used by the other device; ignore VPN/virtual adapters.');
 if(process.send)process.send({ready:true,port,fresh});
});
listener.on('error',error=>{console.error(error.message);closeDatabase();process.exitCode=1;});
let closing=false;function stop(){if(closing)return;closing=true;listener.close(()=>{closeDatabase();process.exit(0);});listener.closeIdleConnections();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
// Used only by the isolated packaging check; not an HTTP or LAN shutdown endpoint.
process.on('message',m=>{if(m==='stop')stop();});

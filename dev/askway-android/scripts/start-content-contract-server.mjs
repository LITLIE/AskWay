import {resolve,sep} from 'node:path';
import {writeFileSync,existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-product-experience');mkdirSync(scratch,{recursive:true});
const run=mkdtempSync(resolve(scratch,'android-contract-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),MEDIA_PATH:resolve(run,'media'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',NODE_ENV:'test',LOG_LEVEL:'silent',JWT_SECRET:'android-http-isolated-test-secret-0123456789',TEMP:run,TMP:run,NODE_DISABLE_COMPILE_CACHE:'1',AUTH_RATE_MAX:'1000'});
const {runSeed}=await import('../../askway-server/dist/db/seed.js');
const {closeDatabase}=await import('../../askway-server/dist/db/index.js');
const {createApp}=await import('../../askway-server/dist/app.js');
runSeed();const server=createApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const origin=`http://127.0.0.1:${server.address().port}/`;writeFileSync(resolve(run,'origin.txt'),origin);
console.log(JSON.stringify({origin,originFile:resolve(run,'origin.txt'),stopFile:resolve(run,'stop'),scope:'Isolated synthetic Android API contract service; no business database.'},null,2));
let closing=false;
function stop(){if(closing)return;closing=true;clearInterval(timer);server.closeAllConnections();server.close(()=>{closeDatabase();if(!run.startsWith(scratch+sep))throw new Error('Cleanup outside workspace refused');rmSync(run,{recursive:true,force:true});process.exit(0);});}
const timer=setInterval(()=>{if(existsSync(resolve(run,'stop')))stop();},500);
process.on('SIGINT',stop);process.on('SIGTERM',stop);setTimeout(stop,15*60*1000).unref();

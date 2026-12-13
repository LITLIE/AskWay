import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
export const root=path.dirname(fileURLToPath(import.meta.url));
export const server=path.join(root,'server');
export function prepare(){
 process.chdir(server);
 const temporary=path.join(root,'.agent_tmp');fs.mkdirSync(temporary,{recursive:true});
 process.env.TEMP=temporary;process.env.TMP=temporary;process.env.NODE_DISABLE_COMPILE_CACHE='1';
 const envPath=path.join(server,'.env');
 if(!fs.existsSync(envPath))fs.writeFileSync(envPath,[
  '# Generated on first use. Keep private; edit here then restart.',
  'PORT=3000','NODE_ENV=production','MAP_PROVIDER=local','AMAP_WEB_KEY=',
  'LLM_API_KEY=','LLM_BASE_URL=','LLM_MODEL=','LLM_FALLBACK_MODELS=',
  'LLM_TIMEOUT_MS=30000','JWT_SECRET='+randomBytes(32).toString('hex'),
  'JWT_EXPIRES_IN=604800','DB_PATH=data/askway.db','MEDIA_PATH=data/media',
  'CORS_ORIGIN=http://localhost:5173','LOG_LEVEL=info',''
 ].join('\n'),{flag:'wx'});
 // Only this process: use this kit's file, not another service's inherited settings.
 for(const key of ['PORT','NODE_ENV','MAP_PROVIDER','AMAP_WEB_KEY','AMAP_WEB_BASE','LLM_API_KEY','LLM_BASE_URL','LLM_MODEL','LLM_FALLBACK_MODELS','LLM_TIMEOUT_MS','LLM_BREAKER_THRESHOLD','LLM_COOLDOWN_MS','JWT_SECRET','JWT_EXPIRES_IN','DB_PATH','MEDIA_PATH','CORS_ORIGIN','AUTH_RATE_MAX','LOG_LEVEL'])delete process.env[key];
 const require=createRequire(path.join(server,'package.json'));require('dotenv').config({path:envPath});
 for(const key of ['DB_PATH','MEDIA_PATH']){
  const target=path.resolve(server,process.env[key]||'');
  const relative=path.relative(root,target);
  if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error(key+' must stay inside this portable folder.');
 }
 return {envPath};
}

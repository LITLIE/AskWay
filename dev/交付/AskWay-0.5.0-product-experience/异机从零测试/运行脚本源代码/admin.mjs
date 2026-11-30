import {createInterface} from 'node:readline/promises';
import {spawnSync} from 'node:child_process';
import {server,prepare} from './environment.mjs';
prepare();const rl=createInterface({input:process.stdin,output:process.stdout});
try{const account=(await rl.question('请输入已经注册的账号（不是昵称）：')).trim();if(!account)throw Error('账号不能为空');const result=spawnSync(process.execPath,['scripts/set-admin.mjs',account],{cwd:server,env:process.env,stdio:'inherit',windowsHide:true});process.exitCode=result.status??1;}finally{rl.close();}

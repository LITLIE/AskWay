/** Small pre-integration TDD runner using the existing readonly JDK/Kotlin/JUnit runtime. */
import {mkdirSync,readdirSync,existsSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {spawnSync} from 'node:child_process';import {resolve,dirname,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(project,'../..');
const name=process.argv[2];if(!/^[a-z0-9-]+$/.test(name??''))throw Error('Unique run name required');
const run=resolve(workspace,'.agent_tmp/askway-g4/preference-jvm',name),evidence=resolve(project,'docs/waypoint-reminders-2026-11-09/verification',name);
for(const target of [run,evidence]){if(existsSync(target))throw Error('Refuse reused output');for(let a=target;a.startsWith(workspace+sep);a=dirname(a))if(existsSync(a)&&(lstatSync(a).isSymbolicLink()||!realpathSync(a).startsWith(realpathSync(workspace)+sep)))throw Error('Linked output refused');mkdirSync(target,{recursive:true});}
const tmp=resolve(run,'tmp'),home=resolve(run,'java-home'),classes=resolve(run,'classes');for(const p of [tmp,home,classes])mkdirSync(p);
const deps='C:/Users/wzc/.gradle/caches/modules-2/files-2.1',java='C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe';
function jar(group,artifact,version){const root=resolve(deps,group,artifact,version);if(!existsSync(root))throw Error('Existing dependency missing; no download');for(const dir of readdirSync(root)){const parent=resolve(root,dir);for(const file of readdirSync(parent))if(file.endsWith('.jar')&&!file.includes('-sources')&&!file.includes('-javadoc'))return resolve(parent,file);}throw Error('Existing jar missing');}
const std=jar('org.jetbrains.kotlin','kotlin-stdlib','1.9.24'),annotations=jar('org.jetbrains','annotations','13.0');
const compiler=[jar('org.jetbrains.kotlin','kotlin-compiler-embeddable','1.9.24'),std,jar('org.jetbrains.kotlin','kotlin-script-runtime','1.9.24'),jar('org.jetbrains.kotlin','kotlin-reflect','1.6.10'),jar('org.jetbrains.intellij.deps','trove4j','1.0.20200330'),annotations].join(sep==='\\'?';':':');
const adapter=process.argv[3]==='--adapter',parentName=process.argv[4];
if(adapter&&!/^[a-zA-Z0-9_-]+$/.test(parentName??''))throw Error('A registered parent JVM run is required');
const parentClasses=adapter?resolve(project,'askway-android/.agent_tmp/pure-jvm-tests',parentName,'classes'):null;
if(parentClasses&&!existsSync(parentClasses))throw Error('Compile the existing registered JVM entry first');
const cp=[...(parentClasses?[parentClasses]:[]),std,annotations,jar('org.jetbrains.kotlinx','kotlinx-coroutines-core-jvm','1.8.1'),jar('com.google.code.gson','gson','2.10.1'),jar('junit','junit','4.13.2'),jar('org.hamcrest','hamcrest-core','1.3')].join(sep==='\\'?';':':');
const options=['-XX:-UsePerfData',`-Djava.io.tmpdir=${tmp}`,`-Duser.home=${home}`,`-Didea.system.path=${home}/idea-system`,`-Didea.config.path=${home}/idea-config`];
const env={...process.env,TEMP:tmp,TMP:tmp,JAVA_TOOL_OPTIONS:'',JDK_JAVA_OPTIONS:'',_JAVA_OPTIONS:''};
const startedAt=new Date().toISOString();
const sources=adapter?['main/java/com/askway/app/guide/AlongRouteReminderAdapter.kt','test/java/com/askway/app/guide/AlongRouteReminderLifecycleTest.kt']:['main/java/com/askway/app/data/AlongRouteReminderPreference.kt','test/java/com/askway/app/data/AlongRouteReminderPreferenceTest.kt'];
const testClass=adapter?'com.askway.app.guide.AlongRouteReminderLifecycleTest':'com.askway.app.data.AlongRouteReminderPreferenceTest';
const compile=spawnSync(java,[...options,'-cp',compiler,'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler','-no-stdlib','-no-reflect','-jvm-target','17','-classpath',cp,'-d',classes,...sources.map(p=>resolve(project,'askway-android/app/src',p))],{cwd:project,env,encoding:'utf8',windowsHide:true});
writeFileSync(resolve(evidence,'compile.log'),(compile.stdout??'')+(compile.stderr??''));if(compile.status!==0){console.log('Preference compilation failed; inspect workspace evidence');process.exitCode=1;}else{
 const result=spawnSync(java,[...options,'-cp',[classes,cp].join(sep==='\\'?';':':'),'org.junit.runner.JUnitCore',testClass],{cwd:project,env,encoding:'utf8',windowsHide:true});
 const log=(result.stdout??'')+(result.stderr??'');writeFileSync(resolve(evidence,'tests.log'),log);writeFileSync(resolve(evidence,'run.json'),JSON.stringify({startedAt,endedAt:new Date().toISOString(),exitCode:result.status,scope:'Actual preference boundary, existing readonly dependencies, no Android device'},null,2));console.log(log);process.exitCode=result.status??1;
}

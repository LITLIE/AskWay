/** Focused TDD boundary runner; existing compiler/JUnit read only, all output in workspace. */
import {mkdirSync,readdirSync,readFileSync,writeFileSync,existsSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(dev,'../..'),android=resolve(dev,'askway-android');
const name=process.argv[2];if(!/^[a-z0-9-]+$/.test(name??''))throw Error('Unique run name required');
const run=resolve(workspace,'.agent_tmp/askway-g5/typography-jvm',name),evidence=resolve(dev,'docs/typography-polish-2026-11-10/verification',name);
for(const target of [run,evidence]) {
  if(existsSync(target))throw Error('Refuse existing run');
  for(let p=target;p.startsWith(workspace+sep);p=dirname(p))if(existsSync(p)&&(lstatSync(p).isSymbolicLink()||!realpathSync(p).startsWith(realpathSync(workspace)+sep)))throw Error('Linked output refused');
  mkdirSync(target,{recursive:true});
}
const tmp=resolve(run,'tmp'),home=resolve(run,'java-home'),classes=resolve(run,'classes');[tmp,home,classes].forEach(p=>mkdirSync(p));
const deps=resolve(workspace,'.agent_cache/askway-gradle/caches/modules-2/files-2.1'),java='C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe',javac=resolve(dirname(java),'javac.exe');
function jar(group,artifact,version) {
  const p=resolve(deps,group,artifact,version);if(!existsSync(p))throw Error('Existing dependency missing; no install');
  for(const hash of readdirSync(p))for(const file of readdirSync(resolve(p,hash)))if(file.endsWith('.jar')&&!file.includes('-sources')&&!file.includes('-javadoc'))return resolve(p,hash,file);
  throw Error('Existing jar not found');
}
const std=jar('org.jetbrains.kotlin','kotlin-stdlib','1.9.24'),annotations=jar('org.jetbrains','annotations','13.0');
const compiler=[jar('org.jetbrains.kotlin','kotlin-compiler-embeddable','1.9.24'),std,jar('org.jetbrains.kotlin','kotlin-script-runtime','1.9.24'),jar('org.jetbrains.kotlin','kotlin-reflect','1.6.10'),jar('org.jetbrains.intellij.deps','trove4j','1.0.20200330'),annotations].join(delimiter);
const session=process.argv[3]==='--session',parentName=process.argv[4];
if(session&&!/^[a-z0-9-]+$/.test(parentName??''))throw Error('Registered parent run required');
const parent=session?resolve(android,'.agent_tmp/pure-jvm-tests',parentName):null;
if(parent&&!existsSync(resolve(parent,'classes')))throw Error('Compile the registered JVM entry first');
const cp=[classes,...(parent?[resolve(parent,'classes'),resolve(parent,'android-stubs')]:[]),std,annotations,jar('org.jetbrains.kotlinx','kotlinx-coroutines-core-jvm','1.8.1'),jar('com.google.code.gson','gson','2.10.1'),jar('junit','junit','4.13.2'),jar('org.hamcrest','hamcrest-core','1.3')].join(delimiter);
const opts=['-XX:-UsePerfData',`-Djava.io.tmpdir=${tmp}`,`-Duser.home=${home}`,`-Didea.system.path=${home}/idea-system`,`-Didea.config.path=${home}/idea-config`,`-XX:ErrorFile=${tmp}/hs_err_pid%p.log`];
const env={...process.env,TEMP:tmp,TMP:tmp,JAVA_TOOL_OPTIONS:'',JDK_JAVA_OPTIONS:'',_JAVA_OPTIONS:''},startedAt=new Date().toISOString();
function exec(exe,args,label) {
  const r=spawnSync(exe,args,{cwd:android,env,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
  writeFileSync(resolve(evidence,label+'.log'),(r.stdout??'')+(r.stderr??''),{flag:'wx'});return r;
}
const stub=exec(javac,[...opts.map(o=>'-J'+o),'--release','17','-encoding','UTF-8','-d',classes,resolve(android,'scripts/jvm-tests/stubs/com/askway/app/R.java')],'resource-identity');
if(stub.status!==0)throw Error('Resource identity compilation failed');
const sources=['TextScale.kt','TextScalePreference.kt','TypographyResources.kt','TypographyBinding.kt'].map(p=>resolve(android,'app/src/main/java/com/askway/app/ui/typography',p));
const tests=['TextScalePreferenceTest','TypographyResourcesTest','TypographyBindingTest','TypographyTreeTest'];
tests.push('GlyphFrameTest');
tests.push('MapLabelLayoutTest');
tests.push('TypographyRefreshGateTest');
tests.push('DateTimeInputTest');
sources.push(resolve(android,'app/src/main/java/com/askway/app/ui/typography/DateTimeInput.kt'));
sources.push(resolve(android,'app/src/main/java/com/askway/app/ui/typography/TypographyRefreshGate.kt'));
sources.push(resolve(android,'app/src/main/java/com/askway/app/ui/typography/GlyphFrame.kt'));
sources.push(resolve(android,'app/src/main/java/com/askway/app/ui/typography/MapLabelLayout.kt'));
sources.push(resolve(android,'app/src/main/java/com/askway/app/ui/typography/TypographyTree.kt'));
if(session)sources.push(resolve(android,'app/src/main/java/com/askway/app/data/AppPrefs.kt'),resolve(android,'scripts/jvm-tests/TextScaleSessionTest.kt'));
const compile=exec(java,[...opts,'-cp',compiler,'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler','-no-stdlib','-no-reflect','-jvm-target','17','-classpath',cp,'-d',classes,...sources,...tests.map(p=>resolve(android,'app/src/test/java/com/askway/app/ui/typography',p+'.kt'))],'compile');
if(compile.status!==0)throw Error('Typography test compilation failed; inspect workspace evidence');
const result=exec(java,[...opts,'-cp',cp,'org.junit.runner.JUnitCore',...tests.map(t=>'com.askway.app.ui.typography.'+t),...(session?['com.askway.app.data.TextScaleSessionTest']:[])],'tests');
const output=(result.stdout??'')+(result.stderr??'');
const green=output.match(/OK \((\d+) tests\)/),red=output.match(/Tests run: (\d+),\s+Failures: (\d+)/);
const counts={tests:Number(green?.[1]??red?.[1]??0),failures:Number(red?.[2]??0)};
writeFileSync(resolve(evidence,'run.json'),JSON.stringify({startedAt,endedAt:new Date().toISOString(),exitCode:result.status,...counts,scope:'Production preference/resource identity/StateFlow binding, no Android Views or platform rendering'},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({exitCode:result.status,...counts,evidence}));process.exitCode=result.status??1;

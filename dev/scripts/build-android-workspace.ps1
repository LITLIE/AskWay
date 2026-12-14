param([string]$Task = ':app:assembleDebug', [switch]$RerunTasks, [switch]$StripNative)
$ErrorActionPreference = 'Stop'
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$android = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\askway-android'))
$cache = Join-Path $workspace '.agent_cache\askway-gradle'
$androidUser = Join-Path $workspace '.agent_cache\askway-android-user'
$temporary = Join-Path $workspace '.agent_tmp\askway-upgrade\android-build'
$javaUser = Join-Path $temporary 'java-user'
$gradleRoot = 'C:\Users\wzc\.gradle\wrapper\dists\gradle-8.5-bin\5hry6tgzq0wontdz18qo6fdj9\gradle-8.5'
$jdk = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot'
$sdk = 'D:\AndroidSdk\Sdk'
$launcher = Join-Path $gradleRoot 'lib\gradle-launcher-8.5.jar'
foreach($required in @($launcher,(Join-Path $jdk 'bin\java.exe'),(Join-Path $sdk 'platforms\android-34\android.jar'))) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "Required existing tool missing: $required. No download attempted." }
}
foreach($output in @($cache,$androidUser,$temporary,$javaUser)) {
  if (-not $output.StartsWith($workspace + '\',[StringComparison]::OrdinalIgnoreCase)) {throw 'Output outside workspace'}
  New-Item -ItemType Directory -Force -Path $output | Out-Null
}
$existingDebugKey = 'C:\Users\wzc\.android\debug.keystore'
$workspaceDebugKey = Join-Path $androidUser 'debug.keystore'
if (-not (Test-Path -LiteralPath $workspaceDebugKey) -and (Test-Path -LiteralPath $existingDebugKey)) {
  Copy-Item -LiteralPath $existingDebugKey -Destination $workspaceDebugKey
}
# javac/Kapt's ZIP filesystem may request access unsupported by an external read-only cache.
# Copy existing dependencies into the workspace; no package download or external cache mutation.
$dependencyCache = Join-Path $cache 'caches\modules-2'
if (-not (Test-Path -LiteralPath (Join-Path $dependencyCache 'files-2.1'))) {
  New-Item -ItemType Directory -Force -Path $dependencyCache | Out-Null
  foreach($entry in Get-ChildItem -LiteralPath 'C:\Users\wzc\.gradle\caches\modules-2' -Force) {
    if ($entry.Name -notin @('modules-2.lock','gc.properties')) { Copy-Item -LiteralPath $entry.FullName -Destination $dependencyCache -Recurse -Force }
  }
}
$vars = @('JAVA_HOME','ANDROID_HOME','ANDROID_SDK_ROOT','ANDROID_USER_HOME','ANDROID_PREFS_ROOT','ANDROID_SDK_HOME','GRADLE_USER_HOME','GRADLE_RO_DEP_CACHE','TEMP','TMP','JAVA_TOOL_OPTIONS','JDK_JAVA_OPTIONS','_JAVA_OPTIONS')
$prior = @{}
foreach($name in $vars) {$prior[$name] = [Environment]::GetEnvironmentVariable($name,'Process')}
try {
  $env:JAVA_HOME=$jdk
  $env:ANDROID_HOME=$sdk
  $env:ANDROID_SDK_ROOT=$sdk
  $env:ANDROID_USER_HOME=$androidUser
  [Environment]::SetEnvironmentVariable('ANDROID_PREFS_ROOT',$null,'Process')
  [Environment]::SetEnvironmentVariable('ANDROID_SDK_HOME',$null,'Process')
  $env:GRADLE_USER_HOME=$cache
  [Environment]::SetEnvironmentVariable('GRADLE_RO_DEP_CACHE',$null,'Process')
  $env:TEMP=$temporary
  $env:TMP=$temporary
  $env:JAVA_TOOL_OPTIONS="-XX:-UsePerfData -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -Djava.io.tmpdir=$temporary -Duser.home=$javaUser -XX:ErrorFile=$temporary\hs_err_pid%p.log"
  $env:JDK_JAVA_OPTIONS=''
  $env:_JAVA_OPTIONS=''
  # Windows Java 21 reads @argument files using the native codepage; verified here with --dry-run.
  # Gradle 8.5 must write worker argument files in that same encoding for Chinese workspace paths.
  $gradleEncoding = if ($Task -match '(?i)test') { 'GBK' } else { 'UTF-8' }
  $jvmArgs="-Xmx2048m -Dfile.encoding=$gradleEncoding -XX:-UsePerfData -Djava.io.tmpdir=$temporary -Duser.home=$javaUser"
  $arguments=@('-cp',$launcher,'org.gradle.launcher.GradleMain','-p',$android,'-g',$cache,
    '--project-cache-dir',(Join-Path $android '.agent_cache\gradle-project'),'--offline','--no-daemon','--console=plain','--stacktrace',
    '-Dorg.gradle.java.installations.auto-download=false', '-Dorg.gradle.java.installations.auto-detect=false',
    "-Dorg.gradle.java.home=$jdk","-Dorg.gradle.jvmargs=$jvmArgs",'-Pandroid.builder.sdkDownload=false',
    '-Pkotlin.compiler.execution.strategy=in-process',$Task)
  if ($StripNative) { $arguments += '-PaskwayStripNative' }
  if ($RerunTasks) { $arguments += @('--rerun-tasks','--no-build-cache') }
  $start = [Diagnostics.ProcessStartInfo]::new()
  $start.FileName = Join-Path $jdk 'bin\java.exe'
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  foreach($argument in $arguments) {$start.ArgumentList.Add($argument)}
  # Empty deprecated variables are still interpreted as paths by AGP: omit them from the native block.
  foreach($name in @('ANDROID_PREFS_ROOT','ANDROID_SDK_HOME','GRADLE_RO_DEP_CACHE','JDK_JAVA_OPTIONS','_JAVA_OPTIONS')) {$null=$start.Environment.Remove($name)}
  $process = [Diagnostics.Process]::Start($start)
  $stdout = $process.StandardOutput.ReadToEndAsync()
  $stderr = $process.StandardError.ReadToEndAsync()
  $process.WaitForExit()
  $result=$process.ExitCode
  $log = $stdout.GetAwaiter().GetResult() + $stderr.GetAwaiter().GetResult()
  Set-Content -LiteralPath (Join-Path $temporary 'build.log') -Value $log -Encoding utf8
  $log -split "`n" | Select-Object -Last 45
} finally {
  foreach($name in $vars) {[Environment]::SetEnvironmentVariable($name,$prior[$name],'Process')}
}
exit $result

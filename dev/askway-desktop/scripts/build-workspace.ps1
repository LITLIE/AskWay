param([switch]$InstallDependencies,[switch]$Package,[switch]$Smoke,[string]$NodePath='')
$ErrorActionPreference='Stop'
$desktop=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$workspace=[IO.Path]::GetFullPath((Join-Path $desktop '..\..\..'))
if(-not $NodePath){$NodePath=(Get-Command node -CommandType Application | Select-Object -First 1).Source}
$temporary=Join-Path $workspace '.agent_tmp\askway-desktop'
$cache=Join-Path $workspace '.agent_cache\askway-desktop'
foreach($directory in @($temporary,$cache,(Join-Path $cache 'npm'),(Join-Path $cache 'electron'),(Join-Path $cache 'builder'))){New-Item -ItemType Directory -Force -Path $directory | Out-Null}
$vars=@('TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE','PSModuleAnalysisCachePath','npm_config_cache','npm_config_prefix','npm_config_update_notifier','npm_config_devdir','ELECTRON_CACHE','electron_config_cache','ELECTRON_BUILDER_CACHE','NODE_DISABLE_COMPILE_CACHE','ASKWAY_DESKTOP_DATA_DIR','CSC_IDENTITY_AUTO_DISCOVERY','ELECTRON_RUN_AS_NODE')
$prior=@{};foreach($name in $vars){$prior[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
try{
  $env:TEMP=$temporary;$env:TMP=$temporary
  foreach($pair in @{APPDATA='appdata';LOCALAPPDATA='localappdata';USERPROFILE='home'}.GetEnumerator()){$path=Join-Path $temporary $pair.Value;New-Item -ItemType Directory -Force -Path $path|Out-Null;[Environment]::SetEnvironmentVariable($pair.Key,$path,'Process')}
  $env:PSModuleAnalysisCachePath=Join-Path $cache 'powershell-cache'
  $env:npm_config_cache=Join-Path $cache 'npm';$env:npm_config_prefix=Join-Path $cache 'npm-prefix';$env:npm_config_devdir=Join-Path $cache 'node-gyp'
  $env:npm_config_update_notifier='false';$env:ELECTRON_CACHE=Join-Path $cache 'electron';$env:electron_config_cache=$env:ELECTRON_CACHE;$env:ELECTRON_BUILDER_CACHE=Join-Path $cache 'builder'
  $env:NODE_DISABLE_COMPILE_CACHE='1';$env:CSC_IDENTITY_AUTO_DISCOVERY='false';$env:ASKWAY_DESKTOP_DATA_DIR=Join-Path $temporary 'runtime'
  [Environment]::SetEnvironmentVariable('ELECTRON_RUN_AS_NODE',$null,'Process')
  Push-Location $desktop
  if($InstallDependencies){
    $npm=Join-Path (Split-Path $NodePath -Parent) 'node_modules\npm\bin\npm-cli.js'
    if(-not(Test-Path -LiteralPath $npm)){throw 'npm-cli.js not found beside Node; choose an existing full Node installation.'}
    & $NodePath $npm ci --ignore-scripts --no-audit --no-fund
    if($LASTEXITCODE-ne 0){throw 'Dependency installation failed.'}
    & $NodePath 'node_modules/electron/install.js'
    if($LASTEXITCODE-ne 0){throw 'Electron download failed.'}
  }
  $web=Join-Path $desktop '..\askway-web\dist'
  if(-not(Test-Path -LiteralPath (Join-Path $web 'index.html'))){throw 'Build askway-web before packaging the desktop client.'}
  $webCopy=Join-Path $desktop 'web'
  if(Test-Path -LiteralPath $webCopy){$resolved=[IO.Path]::GetFullPath($webCopy);if(-not $resolved.StartsWith($desktop+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe build path'};Remove-Item -LiteralPath $resolved -Recurse -Force}
  New-Item -ItemType Directory -Path $webCopy | Out-Null
  Get-ChildItem -LiteralPath $web -Force | Copy-Item -Destination $webCopy -Recurse -Force
  if($Package){
    & $NodePath 'node_modules/electron-builder/out/cli/cli.js' --win nsis --x64
    if($LASTEXITCODE-ne 0){throw 'Windows packaging failed.'}
  }
  if($Smoke){
    $executable=Join-Path $desktop 'node_modules\electron\dist\electron.exe'
    if(-not(Test-Path -LiteralPath $executable)){throw 'Electron runtime not prepared. Use -InstallDependencies.'}
    $start=[Diagnostics.ProcessStartInfo]::new()
    $start.FileName=$executable;$start.WorkingDirectory=$desktop;$start.UseShellExecute=$false;$start.CreateNoWindow=$true
    $start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
    $start.ArgumentList.Add('.');$start.ArgumentList.Add('--smoke-test')
    $null=$start.Environment.Remove('ELECTRON_RUN_AS_NODE')
    $process=[Diagnostics.Process]::Start($start)
    $stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
    if(-not $process.WaitForExit(45000)){$process.Kill();throw 'Desktop smoke check exceeded 45 seconds.'}
    Set-Content -LiteralPath (Join-Path $temporary 'smoke-stdout.log') -Value $stdout.GetAwaiter().GetResult() -Encoding utf8
    Set-Content -LiteralPath (Join-Path $temporary 'smoke-stderr.log') -Value $stderr.GetAwaiter().GetResult() -Encoding utf8
    if($process.ExitCode-ne 0){throw 'Desktop smoke check failed; inspect runtime/smoke.json.'}
    Get-Content -LiteralPath (Join-Path $env:ASKWAY_DESKTOP_DATA_DIR 'smoke.json') -Raw
  }
}finally{Pop-Location;foreach($name in $vars){[Environment]::SetEnvironmentVariable($name,$prior[$name],'Process')}}




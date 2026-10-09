param(
  [ValidateSet('server','web')][string]$Service = 'server',
  [string]$NodePath = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
)
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$workspace = [IO.Path]::GetFullPath((Join-Path $project '..\..'))
$temporary = Join-Path $workspace '.agent_tmp\askway-local'
New-Item -ItemType Directory -Force -Path $temporary | Out-Null
if (-not (Test-Path -LiteralPath $NodePath -PathType Leaf)) {throw 'Select an existing Node 22 executable with -NodePath; no installation is performed.'}
$previousTemp=$env:TEMP
$previousTmp=$env:TMP
$previousCompileCache=$env:NODE_DISABLE_COMPILE_CACHE
$serviceExitCode=0
try {
  $env:TEMP=$temporary
  $env:TMP=$temporary
  $env:NODE_DISABLE_COMPILE_CACHE='1'
  Push-Location (Join-Path $project ('askway-' + $Service))
  if ($Service -eq 'server') {
    Write-Output 'PC health: http://localhost:3000/api/health ; phone: http://<PC LAN IPv4>:3000/'
    & $NodePath 'dist/app.js'
  } else {
    Write-Output 'Web planning: http://localhost:5173 (start the backend in a separate terminal first)'
    & $NodePath 'node_modules/vite/bin/vite.js' '--host' '127.0.0.1' '--strictPort'
  }
  $serviceExitCode=$LASTEXITCODE
} finally {
  Pop-Location
  $env:TEMP=$previousTemp
  $env:TMP=$previousTmp
  $env:NODE_DISABLE_COMPILE_CACHE=$previousCompileCache
}
exit $serviceExitCode

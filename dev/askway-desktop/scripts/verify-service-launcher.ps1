$ErrorActionPreference='Stop'
$nodePath=(Get-Command node -CommandType Application|Select-Object -First 1).Source
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..'))
$scratch=Join-Path $workspace ('.agent_tmp\askway-desktop\launcher-verification-'+[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
New-Item -ItemType Directory -Force -Path $scratch,(Join-Path $scratch 'media')|Out-Null
$probe=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0);$probe.Start();$port=$probe.LocalEndpoint.Port;$probe.Stop()
$env:PORT=[string]$port;$env:DB_PATH=Join-Path $scratch 'test.db';$env:MEDIA_PATH=Join-Path $scratch 'media';$env:MAP_PROVIDER='local';$env:NODE_ENV='test';$env:LOG_LEVEL='silent';$env:LLM_API_KEY='';$env:AMAP_WEB_KEY='';$env:TEMP=$scratch;$env:TMP=$scratch;$env:PSModuleAnalysisCachePath=Join-Path $scratch 'ps-cache'
$launcher=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\scripts\start-product-service.ps1'))
$processId=$null
try{
  & $launcher -NodePath $nodePath -Action Start
  $state=Get-Content -LiteralPath (Join-Path $workspace '.agent_tmp\askway-product-service\service.json') -Raw|ConvertFrom-Json
  $processId=$state.pid
  if($state.port-ne $port){throw 'Wrong service port'}
  $health=Invoke-RestMethod ('http://127.0.0.1:'+ $port +'/api/health')
  if($health.data.service-ne 'askway-server'){throw 'Health mismatch'}
  & $launcher -Action Status
  & $launcher -Action Start
  $unchanged=Get-Content -LiteralPath (Join-Path $workspace '.agent_tmp\askway-product-service\service.json') -Raw|ConvertFrom-Json
  if($unchanged.pid-ne $processId){throw 'Duplicate service started'}
  [PSCustomObject]@{passed=$true;port=$port;isolatedDatabase=$env:DB_PATH;existingProcessReused=$true;health=$health.data.status}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $scratch 'report.json') -Encoding utf8
  Get-Content -LiteralPath (Join-Path $scratch 'report.json') -Raw
}finally{if($processId){$owned=Get-Process -Id $processId -ErrorAction SilentlyContinue;if($owned-and $owned.Path-eq $nodePath){Stop-Process -Id $processId}}}




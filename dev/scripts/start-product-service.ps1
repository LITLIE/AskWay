param([ValidateSet('Start','Status')][string]$Action='Start',[string]$NodePath='')
$ErrorActionPreference='Stop'
$project=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$workspace=[IO.Path]::GetFullPath((Join-Path $project '..\..'))
$server=Join-Path $project 'askway-server'
$temporary=Join-Path $workspace '.agent_tmp\askway-product-service'
New-Item -ItemType Directory -Force -Path $temporary | Out-Null
$env:TEMP=$temporary;$env:TMP=$temporary;$env:NODE_DISABLE_COMPILE_CACHE='1'
if(-not $NodePath){$found=Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1;if($found){$NodePath=$found.Source}}
if(-not $NodePath-or -not(Test-Path -LiteralPath $NodePath -PathType Leaf)){throw '没有找到现有 Node.js 22。请由维护者准备运行环境，或使用 -NodePath 指定已有 node.exe。'}
if(-not(Test-Path -LiteralPath (Join-Path $server 'dist\app.js'))){throw '缺少服务构建文件 dist/app.js。请先由维护者构建后端。现有数据库未被修改。'}
# Read the exact backend configuration so dotenv quoting/export/comment syntax
# and environment precedence cannot bypass the workspace path checks.
Push-Location $server
try{
  $rawConfig=& $NodePath '--input-type=module' '-e' "import {appConfig} from './dist/config.js'; console.log(JSON.stringify({port:appConfig.port,dbPath:appConfig.dbPath,mediaPath:appConfig.mediaPath}));"
  if($LASTEXITCODE-ne 0){throw '服务配置无法读取，请维护者检查已有 .env。'}
  $settings=$rawConfig | ConvertFrom-Json
}finally{Pop-Location}
$port=$settings.port
if($port-lt 1-or $port-gt 65535){throw '服务 PORT 配置无效。'}
$health='http://127.0.0.1:'+ $port +'/api/health'
function Get-Health{try{$response=Invoke-RestMethod -Uri $health -TimeoutSec 3;if($response.code-eq 0-and $response.data.service-eq 'askway-server'-and $response.data.status-eq 'up'){return $response.data}}catch{};return $null}
function Show-Addresses{
  Write-Host ('本机检查：'+$health)
  $addresses=[System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {$_.OperationalStatus-eq 'Up'} | ForEach-Object {$_.GetIPProperties().UnicastAddresses} | Where-Object {$_.Address.AddressFamily-eq 'InterNetwork'-and -not[System.Net.IPAddress]::IsLoopback($_.Address)-and -not $_.Address.ToString().StartsWith('169.254.')}
  foreach($item in $addresses){Write-Host ('桌面/App 服务地址：http://'+$item.Address.ToString()+':'+$port)}
  if(-not $addresses){Write-Host '未找到可用局域网 IPv4，请先连接局域网。'}
}
$existing=Get-Health
if($existing){Write-Host ('问途服务已运行，版本 '+$existing.version);Show-Addresses;exit 0}
if($Action-eq 'Status'){Write-Host '问途服务当前不可达。请启动服务，并检查地址与端口。';Show-Addresses;exit 1}
$probe=[System.Net.Sockets.TcpClient]::new()
try{$probe.Connect('127.0.0.1',$port);$occupied=$probe.Connected}catch{$occupied=$false}finally{$probe.Dispose()}
if($occupied){throw ('端口 '+$port+' 已被占用，但未通过问途健康检查。为保护现有数据，不会启动第二个服务。')}
foreach($entry in @{DB_PATH=$settings.dbPath;MEDIA_PATH=$settings.mediaPath}.GetEnumerator()){
  $value=$entry.Value
  if($value-and $value-ne ':memory:'){
    $resolved=if([IO.Path]::IsPathRooted($value)){[IO.Path]::GetFullPath($value)}else{[IO.Path]::GetFullPath((Join-Path $server $value))}
    if(-not $resolved.StartsWith($workspace+'\',[StringComparison]::OrdinalIgnoreCase)){throw ('配置 '+$entry.Key+' 指向工作区外，未启动。请先确认数据目录范围：'+$resolved)}
  }
}
$stdout=Join-Path $temporary 'server-output.log';$stderr=Join-Path $temporary 'server-error.log'
$process=Start-Process -FilePath $NodePath -ArgumentList 'dist/app.js' -WorkingDirectory $server -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$ready=$null
for($attempt=0;$attempt-lt 30;$attempt++){Start-Sleep -Milliseconds 400;if($process.HasExited){break};$ready=Get-Health;if($ready){break}}
if(-not $ready){throw ('服务未能启动。请维护者查看 '+$stderr+'；常见原因是端口占用或现有配置缺失。')}
[PSCustomObject]@{pid=$process.Id;port=$port;startedAt=[DateTime]::UtcNow.ToString('o');directory=$server} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $temporary 'service.json') -Encoding utf8
Write-Host '问途服务已启动。此窗口可以关闭，服务会继续运行。'
Show-Addresses
Write-Host ('服务 PID：'+$process.Id+'；日志：'+$temporary)
Write-Host '账号、行程和配置沿用当前服务目录。没有设置开机启动、系统服务或防火墙规则。'






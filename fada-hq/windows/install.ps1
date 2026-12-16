# Fada HQ installer for Windows 10/11.
# Installs Node.js if needed, installs the app, keeps it running 24/7 (starts with Windows, restarts if it stops),
# stops the laptop from sleeping on power, and opens the panel.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# run as administrator (needed for the always-on task and power settings)
$me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  exit
}

$App = Split-Path -Parent $PSScriptRoot
$Data = Join-Path $env:LOCALAPPDATA 'FadaHQ'
$Port = 8787
function Say($t) { Write-Host "`n  $t" -ForegroundColor Cyan }

Say 'Fada HQ: installing...'

# 1) Node.js 22 or newer
function NodeOk { try { $v = (& node -v) -replace 'v', ''; return ([version]$v -ge [version]'22.13.0') } catch { return $false } }
if (-not (NodeOk)) {
  Say 'Installing Node.js (LTS)...'
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (NodeOk)) { throw 'Node.js did not install. Install it from nodejs.org (LTS), then run this again.' }
}
$Node = (Get-Command node).Source
Say "Node $(& node -v) at $Node"

# 2) app packages
Say 'Installing packages...'
Push-Location $App
& npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
Pop-Location

# 3) data folder outside the app folder (updates never touch it)
New-Item -ItemType Directory -Force -Path $Data | Out-Null
Set-Content -Path (Join-Path $App '.datadir') -Value $Data -Encoding ascii -NoNewline
Say "Data: $Data"

# 4) always-on: a scheduled task that starts with Windows, even before anyone signs in, and restarts on failure
$TaskName = 'Fada HQ'
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
$action = New-ScheduledTaskAction -Execute $Node -Argument "`"$App\launcher.js`"" -WorkingDirectory $App
$triggers = @((New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"))
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Principal $principal -Settings $settings | Out-Null
Say 'Registered to start with Windows.'

# 5) never sleep while plugged in; closing the lid does nothing (also on battery, so a power cut does not stop it)
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT
Say 'Power: no sleep on charger, lid close does nothing.'

# 6) start now and open the panel
Start-ScheduledTask -TaskName $TaskName
Say 'Starting...'
$ok = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 750
  try { Invoke-RestMethod "http://localhost:$Port/health" -TimeoutSec 2 | Out-Null; $ok = $true; break } catch {}
}
if (-not $ok) { throw "Fada HQ did not start. Look at $Data\logs\hq.log" }

$codeFile = Join-Path $Data 'setup-code.txt'
if (Test-Path $codeFile) {
  $code = (Get-Content $codeFile -Raw).Trim()
  Write-Host "`n  =========================================" -ForegroundColor Yellow
  Write-Host "    Setup code (first time only):  $code" -ForegroundColor Yellow
  Write-Host "  =========================================`n" -ForegroundColor Yellow
  Start-Process "http://localhost:$Port/?setup=$code"
} else {
  Start-Process "http://localhost:$Port/"
}
Say 'Done. Fada HQ is running. Next: run "2-Phone-Link.bat" to open it from your iPhone.'
Read-Host "`n  Press Enter to close"

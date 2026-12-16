# Stops Fada HQ and removes it from Windows startup. Your data stays in %LOCALAPPDATA%\FadaHQ.
$me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  exit
}
Stop-ScheduledTask -TaskName 'Fada HQ' -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Fada HQ' -Confirm:$false -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'fada-hq' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Write-Host "`n  Fada HQ stopped and removed from startup." -ForegroundColor Cyan
Write-Host "  Your data is still in $env:LOCALAPPDATA\FadaHQ (delete that folder yourself if you want it gone)." -ForegroundColor Cyan
Read-Host "`n  Press Enter to close"

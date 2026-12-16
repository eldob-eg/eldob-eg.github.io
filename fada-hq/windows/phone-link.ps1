# Gives the laptop a fixed private HTTPS address with Tailscale Funnel, so the iPhone app,
# notifications, WhatsApp and Instagram can reach Fada HQ from anywhere.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Port = 8787
function Say($t) { Write-Host "`n  $t" -ForegroundColor Cyan }

$ts = Get-Command tailscale -ErrorAction SilentlyContinue
if (-not $ts) {
  Say 'Installing Tailscale...'
  winget install -e --id Tailscale.Tailscale --accept-source-agreements --accept-package-agreements --silent
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  $ts = Get-Command tailscale -ErrorAction SilentlyContinue
  if (-not $ts) { $p = 'C:\Program Files\Tailscale\tailscale.exe'; if (Test-Path $p) { Set-Alias tailscale $p } else { throw 'Tailscale did not install. Get it from tailscale.com/download' } }
}

# sign in (opens the browser the first time)
$status = (& tailscale status --json | ConvertFrom-Json)
if ($status.BackendState -ne 'Running') {
  Say 'Sign in to Tailscale in the browser window that opens (Google account is fine)...'
  & tailscale up
}

Say 'Turning on the public HTTPS link (Funnel)...'
Say 'If Tailscale shows a link to enable HTTPS or Funnel, open it, click Enable, then come back.'
& tailscale funnel --bg $Port
if ($LASTEXITCODE -ne 0) { throw 'Funnel did not start. Enable HTTPS and Funnel from the link above, then run this again.' }

$name = ((& tailscale status --json | ConvertFrom-Json).Self.DNSName).TrimEnd('.')
$url = "https://$name"
Write-Host "`n  =========================================" -ForegroundColor Yellow
Write-Host "    Your Fada HQ link:  $url" -ForegroundColor Yellow
Write-Host "  =========================================" -ForegroundColor Yellow
Write-Host @"

  1) Put this link in Fada HQ: Settings -> Public link (laptop) -> Save.
  2) On the iPhone, open the link in Safari, sign in,
     then Share -> Add to Home Screen -> Add.
  3) Open "Fada HQ" from the home screen -> Settings -> Turn on notifications.
"@
Set-Clipboard -Value $url
Say 'The link is copied. Paste it in Settings.'
Start-Process "http://localhost:$Port/#/settings"
Read-Host "`n  Press Enter to close"

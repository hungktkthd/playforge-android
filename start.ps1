$ErrorActionPreference = "Stop"
$portableNode = "C:\Users\MCC\.gemini\antigravity\scratch\tools\node"
$cloudflared = "C:\Users\MCC\.gemini\antigravity\scratch\tools\cloudflared.exe"

if (Test-Path "$portableNode\node.exe") {
  $env:PATH = "$portableNode;$env:PATH"
}

$root = $PSScriptRoot
$serverProc = $null
$tunnelLog = Join-Path $root "cloudflared-live.log"
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }

Write-Host "🚀 Đang khởi động PlayForge 3D Realtime Server (Port 4000)..." -ForegroundColor Cyan
$serverProc = Start-Process -FilePath "node" -ArgumentList "src/index.js" -WorkingDirectory "$root\server" -PassThru -NoNewWindow

Start-Sleep -Seconds 2

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.PrefixOrigin -ne "WellKnown" } | Select-Object -First 1 -ExpandProperty IPAddress)
if ($lanIp) {
  Write-Host "📶 Wi-Fi LAN URL: http://$($lanIp):4000" -ForegroundColor Green
}
Write-Host "💻 Localhost URL: http://localhost:4000" -ForegroundColor Green

$tunnelProc = $null
if (Test-Path $cloudflared) {
  Write-Host "🌐 Đang mở đường hầm 4G/5G/Internet (Cloudflare Tunnel)..." -ForegroundColor Yellow
  $tunnelProc = Start-Process -FilePath $cloudflared -ArgumentList "tunnel --url http://localhost:4000 --no-autoupdate" -RedirectStandardError $tunnelLog -PassThru -NoNewWindow

  $publicUrl = $null
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $tunnelLog) {
      $content = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
      if ($content -match "https://[a-z0-9-]+\.trycloudflare\.com") {
        $publicUrl = $matches[0]
        break
      }
    }
  }

  if ($publicUrl) {
    $jsonObj = @{ url = $publicUrl; updatedAt = (Get-Date).ToUniversalTime().ToString("o") }
    $jsonObj | ConvertTo-Json | Set-Content -Path (Join-Path $root "public-server.json") -Encoding UTF8
    Write-Host ""
    Write-Host "📱 LINK CHƠI 4G / 5G / WI-FI BẤT KỲ ĐÂU:" -ForegroundColor Magenta
    Write-Host "   $publicUrl" -ForegroundColor White
    Write-Host ""
  } else {
    Write-Host "⚠️ Không lấy được URL tunnel tự động. Bạn vẫn chơi được qua Wi-Fi LAN." -ForegroundColor Yellow
  }
}

Write-Host "Nhấn Ctrl+C để dừng server & tunnel." -ForegroundColor DarkGray
try {
  Wait-Process -Id $serverProc.Id
} finally {
  if ($tunnelProc -and -not $tunnelProc.HasExited) { Stop-Process -Id $tunnelProc.Id -Force -ErrorAction SilentlyContinue }
  if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue }
}

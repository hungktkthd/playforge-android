$ErrorActionPreference = "Stop"
$portableNode = "C:\Users\MCC\.gemini\antigravity\scratch\tools\node"
if (Test-Path "$portableNode\node.exe") {
  $env:PATH = "$portableNode;$env:PATH"
}

Write-Host "🚀 Đang khởi động PlayForge Realtime Server (Port 4000)..." -ForegroundColor Cyan
Write-Host "📱 App đã build sẵn sẽ tự động chạy tại http://localhost:4000 và qua Wi-Fi LAN cho điện thoại Android!" -ForegroundColor Green

Set-Location "$PSScriptRoot\server"
node src/index.js

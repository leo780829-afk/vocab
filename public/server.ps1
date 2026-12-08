# 天睿學習秘境 英語單字大冒險 - 內建小型網頁伺服器 (Windows PowerShell, 不需安裝任何東西)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $root) { $root = Split-Path -Parent $MyInvocation.MyCommand.Path }
$root = [IO.Path]::GetFullPath($root).TrimEnd('\') + '\'
if (-not (Test-Path (Join-Path $root 'index.html'))) {
  Write-Host "找不到 index.html。請先把 zip 整個「解壓縮」到資料夾，再雙擊資料夾裡的 啟動遊戲.bat。"
  Read-Host "按 Enter 結束"; exit 1
}
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8';
  '.json'='application/json; charset=utf-8'; '.webmanifest'='application/manifest+json'; '.svg'='image/svg+xml';
  '.png'='image/png'; '.jpg'='image/jpeg'; '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.wav'='audio/wav';
  '.woff2'='font/woff2'; '.woff'='font/woff'; '.ico'='image/x-icon'; '.txt'='text/plain; charset=utf-8' }
$l = $null; $port = 0
foreach ($p in 8080, 8081, 8090, 18080, 28080) {
  try {
    $t = New-Object System.Net.HttpListener
    $t.Prefixes.Add("http://localhost:$p/")
    $t.Start(); $l = $t; $port = $p; break
  } catch { }
}
if (-not $l) { Write-Host "無法啟動網頁伺服器（埠都被佔用或被防毒擋住）。"; Read-Host "按 Enter 結束"; exit 1 }
Write-Host "伺服器已啟動： http://localhost:$port/"
Write-Host "遊戲會自動在瀏覽器打開。上課時請不要關閉這個黑色視窗。"
Start-Process "http://localhost:$port/"
while ($l.IsListening) {
  $ctx = $l.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ($rel -eq '') { $rel = 'index.html' }
    $rel = $rel -replace '/', '\'
    $path = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $path -PathType Leaf)) {
      $ext = [IO.Path]::GetExtension($path).ToLower()
      $ctx.Response.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $bytes = [IO.File]::ReadAllBytes($path)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
  } catch { try { $ctx.Response.StatusCode = 500 } catch { } }
  try { $ctx.Response.Close() } catch { }
}

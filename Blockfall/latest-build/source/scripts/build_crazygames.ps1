# Packages the browser client for CrazyGames: dist\crazygames\blockfall-crazygames.zip
#
#   powershell -ExecutionPolicy Bypass -File scripts\build_crazygames.ps1
#       -> player-hosted rooms (default): the player who creates a room hosts it in their browser, no server needed.
#   powershell -ExecutionPolicy Bypass -File scripts\build_crazygames.ps1 -Server wss://game.example.com/ws
#       -> rooms run on YOUR dedicated game server instead (see docs/HOSTING.md).
#
# Build the client first (scripts\build_all.bat). The script checks the CrazyGames file rules:
# relative paths only, file count, initial download size (50 MB, 20 MB for the mobile homepage).
param(
  [string]$Server = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root 'dist\web'
$out = Join-Path $root 'dist\crazygames'
$files = 'index.html', 'index.js', 'index.wasm', 'host.js', 'host.wasm', 'host_worker.js', 'shop.js'

if ($Server -and $Server -notmatch '^wss://') {
  throw "The server URL must start with wss:// (CrazyGames pages are https, browsers block plain ws:// there). Got: $Server"
}
foreach ($f in $files) {
  if (-not (Test-Path (Join-Path $web $f))) { throw "Missing dist\web\$f - run scripts\build_all.bat first." }
}

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
$stage = Join-Path $out 'game'
New-Item -ItemType Directory -Force $stage | Out-Null
foreach ($f in $files) { Copy-Item (Join-Path $web $f) $stage }

$html = Join-Path $stage 'index.html'
$text = [IO.File]::ReadAllText($html)
# (Emscripten minifies the page in release builds: match `window.BF_SERVER=""` with or without spaces)
$re = [regex]'window\.BF_SERVER\s*=\s*""'
if (-not $re.IsMatch($text)) { throw 'window.BF_SERVER="" not found in index.html (web\shell.html changed?)' }
if ($Server) {
  $text = $re.Replace($text, 'window.BF_SERVER="' + $Server + '"', 1)
  [IO.File]::WriteAllText($html, $text, (New-Object Text.UTF8Encoding($false)))
}

# CrazyGames rules: relative paths only, no absolute file references
if ($text -match 'src="/' -or $text -match "src='/") { throw 'index.html uses an absolute path; CrazyGames needs relative paths.' }

$zip = Join-Path $out 'blockfall-crazygames.zip'
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
$bytes = (Get-ChildItem $stage -File | Measure-Object Length -Sum).Sum
$count = (Get-ChildItem $stage -File).Count
Write-Host ("[crazygames] {0} files, {1:N2} MB total (limits: 1500 files, 50 MB; mobile homepage 20 MB)" -f $count, ($bytes / 1MB))
if ($Server) { Write-Host "[crazygames] rooms run on the dedicated server: $Server" }
else { Write-Host "[crazygames] rooms are hosted by the players (no server needed)" }
Write-Host "[crazygames] upload: $zip"

# Packs everything the Linux server needs into dist\server\blockfall-server-package.tar.gz:
# server + shared source, Boost / nlohmann headers, the built web game (dist\web) and scripts/server_setup.sh.
# Upload it to the cloud machine and run server_setup.sh there (see docs/HOSTING.md).
# Run scripts\build_all.bat first so dist\web is up to date.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path 'dist\web\index.wasm')) { throw 'dist\web is missing - run scripts\build_all.bat first' }

$stage = Join-Path $root 'build\server_package'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force "$stage\tests", "$stage\third_party", "$stage\server" | Out-Null
Copy-Item CMakeLists.txt $stage
Copy-Item -Recurse shared "$stage\shared"
Copy-Item -Recurse server\src "$stage\server\src"
Copy-Item tests\shared_tests.cpp "$stage\tests\"
Copy-Item -Recurse third_party\boost "$stage\third_party\boost"
Copy-Item -Recurse third_party\nlohmann "$stage\third_party\nlohmann"
New-Item -ItemType Directory -Force "$stage\web" | Out-Null
Copy-Item dist\web\index.html, dist\web\index.js, dist\web\index.wasm "$stage\web\"
# the setup script must have Linux line endings
$sh = [IO.File]::ReadAllText((Join-Path $root 'scripts\server_setup.sh')) -replace "`r`n", "`n"
[IO.File]::WriteAllText("$stage\server_setup.sh", $sh, (New-Object Text.UTF8Encoding $false))

New-Item -ItemType Directory -Force 'dist\server' | Out-Null
$out = Join-Path $root 'dist\server\blockfall-server-package.tar.gz'
if (Test-Path $out) { Remove-Item $out }
tar -czf $out -C $stage .
Remove-Item -Recurse -Force $stage
$mb = [Math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Output "OK: $out ($mb MB)"

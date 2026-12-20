# One-time toolchain setup for Blockfall (portable, no installers, no admin).
# Installs everything into D:\DevTools (override with -Root) and third-party sources into ..\third_party.
param([string]$Root = "D:\DevTools")
$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"
$proj = Split-Path -Parent $PSScriptRoot
$tp = Join-Path $proj "third_party"
New-Item -ItemType Directory -Force $Root, $tp, "$Root\_dl" | Out-Null
$env:TEMP = "$Root\_dl"; $env:TMP = "$Root\_dl"

function Get-File($url, $out) {
  if (Test-Path $out) { return }
  Write-Host "Downloading $url"
  curl.exe -sS -L --fail --retry 3 -o "$out.part" $url
  if ($LASTEXITCODE -ne 0) { throw "download failed: $url" }
  Move-Item "$out.part" $out
}
function Expand-To($zip, $dest) {
  Write-Host "Extracting $zip"
  $7z = "C:\Program Files\7-Zip\7z.exe"
  if (Test-Path $7z) { & $7z x -y "-o$dest" $zip | Out-Null } else { Expand-Archive -Force $zip $dest }
}

# 1. MinGW-w64 GCC (WinLibs, UCRT, posix threads)
if (-not (Test-Path "$Root\mingw64\bin\g++.exe")) {
  $z = "$Root\_dl\winlibs.zip"
  Get-File "https://github.com/brechtsanders/winlibs_mingw/releases/download/14.2.0posix-19.1.1-12.0.0-ucrt-r2/winlibs-x86_64-posix-seh-gcc-14.2.0-mingw-w64ucrt-12.0.0-r2.zip" $z
  Expand-To $z $Root
}
# 2. CMake
if (-not (Test-Path "$Root\cmake\bin\cmake.exe")) {
  $z = "$Root\_dl\cmake.zip"
  Get-File "https://github.com/Kitware/CMake/releases/download/v3.30.5/cmake-3.30.5-windows-x86_64.zip" $z
  Expand-To $z "$Root\_dl\cmake_x"
  Move-Item "$Root\_dl\cmake_x\cmake-3.30.5-windows-x86_64" "$Root\cmake"
}
# 3. Ninja
if (-not (Test-Path "$Root\ninja\ninja.exe")) {
  $z = "$Root\_dl\ninja.zip"
  Get-File "https://github.com/ninja-build/ninja/releases/download/v1.12.1/ninja-win.zip" $z
  Expand-To $z "$Root\ninja"
}
# 4. Boost headers (Asio + Beast are header-only)
if (-not (Test-Path "$tp\boost\boost\beast.hpp")) {
  $z = "$Root\_dl\boost.7z"
  Get-File "https://archives.boost.io/release/1.86.0/source/boost_1_86_0.7z" $z
  Expand-To $z "$Root\_dl\boost_x"
  New-Item -ItemType Directory -Force "$tp\boost" | Out-Null
  Move-Item "$Root\_dl\boost_x\boost_1_86_0\boost" "$tp\boost\boost"
}
# 5. nlohmann/json
if (-not (Test-Path "$tp\nlohmann\nlohmann\json.hpp")) {
  New-Item -ItemType Directory -Force "$tp\nlohmann\nlohmann" | Out-Null
  Get-File "https://github.com/nlohmann/json/releases/download/v3.11.3/json.hpp" "$tp\nlohmann\nlohmann\json.hpp"
}
# 6. raylib source
if (-not (Test-Path "$tp\raylib\src\raylib.h")) {
  $z = "$Root\_dl\raylib.zip"
  Get-File "https://github.com/raysan5/raylib/archive/refs/tags/5.5.zip" $z
  Expand-To $z "$Root\_dl\raylib_x"
  Move-Item "$Root\_dl\raylib_x\raylib-5.5" "$tp\raylib"
}
# 7. Emscripten SDK
if (-not (Test-Path "$Root\emsdk\upstream\emscripten\emcc.py")) {
  if (-not (Test-Path "$Root\emsdk")) { git clone --depth 1 https://github.com/emscripten-core/emsdk.git "$Root\emsdk" }
  Push-Location "$Root\emsdk"
  & .\emsdk.bat install 3.1.74; if ($LASTEXITCODE -ne 0) { throw "emsdk install failed" }
  & .\emsdk.bat activate 3.1.74 | Out-Null
  Pop-Location
}
Write-Host "TOOLCHAIN READY in $Root"



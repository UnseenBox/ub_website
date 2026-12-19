@echo off
rem Builds the native server (MinGW GCC) and the browser client (Emscripten -> WebAssembly).
rem Output: dist\blockfall_server.exe and dist\web\index.html/.js/.wasm
setlocal
cd /d "%~dp0.."
call scripts\env.bat

where g++ >nul 2>&1 || (echo [build] ERROR: g++ not found. Run: powershell -ExecutionPolicy Bypass -File scripts\setup_toolchain.ps1 & exit /b 1)
where cmake >nul 2>&1 || (echo [build] ERROR: cmake not found. Run scripts\setup_toolchain.ps1 & exit /b 1)
where emcmake >nul 2>&1 || (echo [build] ERROR: Emscripten not found. Run scripts\setup_toolchain.ps1 & exit /b 1)

echo [build] === Native server ===
cmake -S . -B build\server -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=gcc -DCMAKE_CXX_COMPILER=g++ >build\server_configure.log 2>&1
if errorlevel 1 (type build\server_configure.log & echo [build] ERROR: server configure failed & exit /b 1)
cmake --build build\server
if errorlevel 1 (echo [build] ERROR: server build failed & exit /b 1)

echo [build] === Shared tests ===
dist\tests\shared_tests.exe
if errorlevel 1 (echo [build] ERROR: shared tests failed & exit /b 1)

echo [build] === Browser client (WebAssembly) ===
call emcmake cmake -S . -B build\web -G Ninja -DCMAKE_BUILD_TYPE=Release >build\web_configure.log 2>&1
if errorlevel 1 (type build\web_configure.log & echo [build] ERROR: web configure failed & exit /b 1)
cmake --build build\web
if errorlevel 1 (echo [build] ERROR: web client build failed & exit /b 1)

echo [build] OK: dist\blockfall_server.exe and dist\web\index.html
exit /b 0

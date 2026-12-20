@echo off
rem Starts the Blockfall server (HTTP + WebSocket on one port) and opens two independent browser windows.
setlocal
cd /d "%~dp0.."
set PORT=8081
set URL=http://localhost:%PORT%/

if not exist dist\blockfall_server.exe (echo [run] No build found, building first... & call scripts\build_all.bat || exit /b 1)
if not exist dist\web\index.wasm (echo [run] No web build found, building first... & call scripts\build_all.bat || exit /b 1)
if not exist build mkdir build

rem --- start the server unless one is already answering
curl.exe -s -o nul -m 1 %URL%health && (echo [run] Server already running on port %PORT%) && goto :ready
echo [run] Starting server on port %PORT% ...
powershell -NoProfile -Command "$p = Start-Process -FilePath 'dist\blockfall_server.exe' -ArgumentList '--port %PORT% --web dist\web' -WorkingDirectory '%CD%' -RedirectStandardOutput 'build\server.log' -RedirectStandardError 'build\server_err.log' -WindowStyle Hidden -PassThru; $p.Id | Out-File -Encoding ascii 'build\server.pid'"

rem --- wait until the server answers (up to ~15 s)
set /a TRIES=0
:wait
curl.exe -s -o nul -m 1 %URL%health && goto :ready
set /a TRIES+=1
if %TRIES% GEQ 30 (echo [run] ERROR: server did not start. See build\server_err.log & type build\server_err.log & exit /b 1)
powershell -NoProfile -Command "Start-Sleep -Milliseconds 500"
goto :wait

:ready
echo [run] Server ready at %URL%

rem --- find a Chromium browser (Chrome, then Edge, then Brave)
set "BROWSER="
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe") do (
  if not defined BROWSER if exist %%B set "BROWSER=%%~B"
)
if not defined BROWSER (
  echo [run] No Chrome/Edge found. Open %URL% in two browser windows yourself.
  start "" %URL%
  start "" %URL%
  exit /b 0
)

rem Two separate temporary profiles = two fully independent clients, placed side by side.
rem The flags keep the window that does not have focus running at full speed.
set FLAGS=--no-first-run --no-default-browser-check --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows
echo [run] Opening two windows with %BROWSER%
start "" "%BROWSER%" --user-data-dir="%CD%\build\browser_p1" %FLAGS% --window-position=0,0 --window-size=960,1000 --new-window %URL%
start "" "%BROWSER%" --user-data-dir="%CD%\build\browser_p2" %FLAGS% --window-position=960,0 --window-size=960,1000 --new-window %URL%
echo [run] Click Join in each window. Stop everything with scripts\stop_local_test.bat
exit /b 0

@echo off
rem Automated tests against a real server on port 8090 (started with --test, which allows test-only
rem item / teleport requests): raw-WebSocket server validation, items, restart vote, two headless Chrome clients
rem (these four with --bots 0), then rooms and bots, then player-hosted rooms (needs internet). Each suite gets a fresh server.
rem BF_SERVER_EXE picks another server build, e.g. build\dist_alt\blockfall_server.exe while play.bat runs.
setlocal
cd /d "%~dp0.."
set PORT=8090
if "%BF_SERVER_EXE%"=="" set "BF_SERVER_EXE=dist\blockfall_server.exe"
if not exist dist\web\index.wasm (echo [test] build first: scripts\build_all.bat & exit /b 1)
where node >nul 2>&1 || (echo [test] Node.js 22+ is required for the test driver & exit /b 1)
if not exist build mkdir build
set RESULT=0

set BOTS=0
call :start_server || goto :end
echo [test] === Server validation (raw WebSocket clients) ===
node tests\server_protocol_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Items (raw WebSocket clients) ===
node tests\items_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Restart vote (raw WebSocket clients) ===
node tests\vote_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Physics: reactions, blocks, collapse, physics items (raw WebSocket clients) ===
node tests\physics_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Training room (raw WebSocket client) ===
node tests\training_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Economy: drops, dig pace, tombstones, coin rewards (raw WebSocket clients) ===
node tests\economy_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

call :start_server || goto :end
echo [test] === Two browser clients (headless Chrome) ===
node tests\two_client_test.mjs --url http://localhost:%PORT%/
if errorlevel 1 set RESULT=1
call :stop_server

set BOTS=1
call :start_server || goto :end
echo [test] === Rooms and bots (raw WebSocket clients) ===
node tests\lobby_bots_test.mjs --url ws://localhost:%PORT%/ws
if errorlevel 1 set RESULT=1
call :stop_server

rem player-hosted rooms: the server only serves the page here; needs internet (free MQTT brokers + STUN)
call :start_server || goto :end
echo [test] === Player-hosted rooms (two headless Chrome, WebRTC, needs internet) ===
node tests\p2p_test.mjs --url http://localhost:%PORT%/
if errorlevel 1 set RESULT=1
call :stop_server
goto :end

:start_server
powershell -NoProfile -Command "$p = Start-Process -FilePath '%BF_SERVER_EXE%' -ArgumentList '--port %PORT% --web dist\web --test --bots %BOTS%' -RedirectStandardOutput 'build\test_server.log' -RedirectStandardError 'build\test_server_err.log' -WindowStyle Hidden -PassThru; $p.Id | Out-File -Encoding ascii 'build\test_server.pid'"
set /a TRIES=0
:wait
curl.exe -s -o nul -m 1 http://localhost:%PORT%/health && exit /b 0
set /a TRIES+=1
if %TRIES% GEQ 30 (echo [test] server did not start & set RESULT=1 & call :stop_server & exit /b 1)
powershell -NoProfile -Command "Start-Sleep -Milliseconds 500"
goto :wait

:stop_server
powershell -NoProfile -Command "Stop-Process -Id (Get-Content 'build\test_server.pid') -ErrorAction SilentlyContinue"
del build\test_server.pid >nul 2>&1
powershell -NoProfile -Command "Start-Sleep -Milliseconds 500"
exit /b 0

:end
if %RESULT%==0 (echo [test] ALL TESTS PASSED) else (echo [test] SOME TESTS FAILED)
exit /b %RESULT%

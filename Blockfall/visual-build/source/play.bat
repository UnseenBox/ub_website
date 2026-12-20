@echo off
rem One click: build everything, then start the server and open two game windows.
setlocal
cd /d "%~dp0"
echo === Blockfall: build + play ===
call scripts\stop_local_test.bat >nul 2>&1
call scripts\build_all.bat
if errorlevel 1 (
  echo.
  echo BUILD FAILED - see the errors above.
  pause
  exit /b 1
)
call scripts\run_local_test.bat
if errorlevel 1 (
  echo.
  echo LAUNCH FAILED - see build\server_err.log
  pause
  exit /b 1
)
echo.
echo Game running at http://localhost:8081/  - click Join in each window.
echo Press any key here to STOP the server and close the two windows.
pause >nul
call scripts\stop_local_test.bat

@echo off
rem Puts the portable toolchain (scripts\setup_toolchain.ps1) on PATH for this console.
if "%BF_TOOLS%"=="" set "BF_TOOLS=D:\DevTools"
set "PATH=%BF_TOOLS%\mingw64\bin;%BF_TOOLS%\cmake\bin;%BF_TOOLS%\ninja;%PATH%"
set "EMSDK_QUIET=1"
if exist "%BF_TOOLS%\emsdk\emsdk_env.bat" call "%BF_TOOLS%\emsdk\emsdk_env.bat" >nul 2>&1

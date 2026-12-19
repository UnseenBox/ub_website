@echo off
rem Stops the Blockfall server and closes the two test browser windows opened by run_local_test.bat.
setlocal
cd /d "%~dp0.."
powershell -NoProfile -Command ^
  "$ids = @(); if (Test-Path 'build\server.pid') { $ids += [int](Get-Content 'build\server.pid' | Select-Object -First 1) };" ^
  "$ids += (Get-Process blockfall_server -ErrorAction SilentlyContinue).Id;" ^
  "$ids = $ids | Where-Object { $_ } | Sort-Object -Unique;" ^
  "foreach ($i in $ids) { try { Stop-Process -Id $i -ErrorAction Stop; Write-Host ('[stop] server process ' + $i + ' stopped') } catch {} };" ^
  "if (-not $ids) { Write-Host '[stop] no server running' };" ^
  "Remove-Item 'build\server.pid' -ErrorAction SilentlyContinue;" ^
  "$b = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*build\browser_p*' -and $_.Name -match 'chrome|msedge|brave' };" ^
  "$roots = $b | Where-Object { $_.CommandLine -notlike '*--type=*' };" ^
  "foreach ($r in $roots) { try { Stop-Process -Id $r.ProcessId -ErrorAction Stop } catch {} };" ^
  "if ($roots) { Write-Host ('[stop] closed ' + @($roots).Count + ' test browser window(s)') }"
exit /b 0

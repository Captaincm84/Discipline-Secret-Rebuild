@echo off
setlocal
pushd "%~dp0" || (echo Could not open the MT5 bridge folder. & pause & exit /b 1)
echo Testing the MT5 connection. No trade records will be uploaded.
py -u bridge.py --dry-run --once
set "result=%errorlevel%"
echo.
if not "%result%"=="0" echo Test failed. Review the error above.
popd
pause
exit /b %result%

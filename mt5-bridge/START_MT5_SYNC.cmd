@echo off
setlocal
pushd "%~dp0" || (echo Could not open the MT5 bridge folder. & pause & exit /b 1)
echo Starting MT5 trade-history synchronization to Supabase.
echo Keep MT5 and this window open. Press Ctrl+C to stop syncing.
py -u bridge.py
set "result=%errorlevel%"
echo.
if not "%result%"=="0" echo Synchronization stopped with an error. Review the message above.
popd
pause
exit /b %result%

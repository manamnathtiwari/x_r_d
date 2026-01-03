@echo off
REM ============================================
REM XRD Plot Analyzer - Quick Launcher
REM Simple launcher (requires Python installed)
REM ============================================

echo.
echo ============================================
echo   XRD Plot Analyzer
echo ============================================
echo.
echo Starting application...
echo Opening browser at http://127.0.0.1:5000
echo.
echo Press Ctrl+C to stop the application
echo ============================================
echo.

REM Open browser
start http://127.0.0.1:5000

REM Run the application
python app.py

pause

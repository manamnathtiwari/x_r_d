@echo off
REM ============================================
REM XRD Plot Analyzer - Build Script
REM Creates standalone executable
REM ============================================

echo.
echo ============================================
echo   XRD Plot Analyzer - Build Script
echo ============================================
echo.

REM Check if virtual environment exists
if not exist "venv\" (
    echo ERROR: Virtual environment not found!
    echo Please run: python -m venv venv
    pause
    exit /b 1
)

REM Activate virtual environment
echo [1/4] Activating virtual environment...
call venv\Scripts\activate.bat

REM Install PyInstaller if not already installed
echo.
echo [2/4] Installing PyInstaller...
pip install pyinstaller

REM Clean previous builds
echo.
echo [3/4] Cleaning previous builds...
if exist "dist\" rmdir /s /q dist
if exist "build\" rmdir /s /q build

REM Build the executable
echo.
echo [4/4] Building executable...
echo This may take 5-10 minutes...
pyinstaller --clean XRD_Plot_Analyzer.spec

echo.
echo ============================================
if exist "dist\XRD_Plot_Analyzer.exe" (
    echo   BUILD SUCCESSFUL!
    echo ============================================
    echo.
    echo Executable created: dist\XRD_Plot_Analyzer.exe
    echo.
    echo You can now:
    echo   1. Test it: dist\XRD_Plot_Analyzer.exe
    echo   2. Share the entire 'dist' folder
    echo.
) else (
    echo   BUILD FAILED!
    echo ============================================
    echo.
    echo Please check the error messages above.
    echo.
)

pause

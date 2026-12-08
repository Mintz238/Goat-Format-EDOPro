@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not "%~1"=="" (
  python tools\ship_release.py %*
  goto :done
)

echo ==================================================
echo   Classic Goat Pro - Ship ^& Release Automation
echo ==================================================
set /p SUMMARY="Mo ta ngan ban cap nhat (Summary): "
if "%SUMMARY%"=="" set SUMMARY=Release update

echo.
echo Chon che do (Mode):
echo   [Enter] auto       - Tu dong nhan dien (APK neu sua Java/C++/C#, Hybrid neu sua UI/Data)
echo           apk        - Chi build & day APK day du
echo           hybrid     - Build ca APK lan Hot-Patch nhe
echo           patch-only - Chi build & day Hot-Patch nhe (khong build lai APK)
set /p MODE="Mode [auto]: "
if "%MODE%"=="" set MODE=auto

set /p VER="Phien ban moi (de trong de tu tang 1.0.x): "

echo.
if "%VER%"=="" (
  python tools\ship_release.py --mode "%MODE%" --summary "%SUMMARY%"
) else (
  python tools\ship_release.py --mode "%MODE%" --version "%VER%" --summary "%SUMMARY%"
)

:done
set RC=%ERRORLEVEL%
echo.
if %RC% NEQ 0 (
  echo [ERROR] Ship release failed with exit code %RC%.
) else (
  echo [OK] Finished successfully! Check RELEASES.md for full details.
)
pause
exit /b %RC%

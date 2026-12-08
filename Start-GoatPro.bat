@echo off
title Project Ignis: Classic Goat Pro
cd /d "%~dp0app"
if not exist "dist\index.html" (
    echo Building Goat Pro Lobby UI...
    call npm run build
)
start "" /wait npx electron .

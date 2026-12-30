@echo off
title SHELLSHOCK GP Launcher
set LOGFILE=%~dp0shellshock-launch.log
echo [%date% %time%] Launching SHELLSHOCK GP...>> "%LOGFILE%"
if exist "%~dp0release\ShellshockGP.html" (
    echo [%date% %time%] Opening standalone release\ShellshockGP.html>> "%LOGFILE%"
    echo Opening SHELLSHOCK GP standalone build...
    start "" "%~dp0release\ShellshockGP.html"
    exit /b 0
)
echo [%date% %time%] Standalone build missing; falling back to npm.cmd run dev>> "%LOGFILE%"
echo Standalone build not found, starting local dev server...
cd /d "%~dp0"
call npm.cmd run dev >> "%LOGFILE%" 2>&1

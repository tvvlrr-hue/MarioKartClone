@echo off
title SHELLSHOCK GP Launcher
if exist "%~dp0release\ShellshockGP.html" (
    echo Opening SHELLSHOCK GP standalone build...
    start "" "%~dp0release\ShellshockGP.html"
    exit /b 0
)
echo Standalone build not found, starting local dev server...
cd /d "%~dp0"
call npm.cmd run dev

@echo off
setlocal
set PORT=%1
if "%PORT%"=="" set PORT=8080
powershell -ExecutionPolicy Bypass -File "%~dp0run-localhost.ps1" -Port %PORT%

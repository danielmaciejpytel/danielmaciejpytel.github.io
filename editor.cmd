@echo off
chcp 65001 >nul
title Edytor strony
cd /d "%~dp0"
git pull --ff-only --quiet 2>nul || echo Nie pobrano najnowszej wersji ze strony. Edytujesz kopie z tego komputera.
if not exist node_modules call npm install
call npm run edit
if errorlevel 1 pause

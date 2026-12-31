@echo off
rem Serves NEST Gates Rally from the built game in dist to phones and tablets on your home network,
rem and shows the address to type on them. Only while this window is open: close it to stop.
rem StartGame.bat stays on this computer only. Builds the game first if dist is missing.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
	echo Node.js is needed to run the game. Install it from nodejs.org and try again.
	pause
	exit /b 1
)
if not exist "node_modules" (
	echo Installing the game's packages, once...
	call npm install
)
if not exist "dist\index.html" (
	echo Building the game, this takes a minute the first time...
	call npm run build
	if errorlevel 1 (
		echo The build failed. See the messages above.
		pause
		exit /b 1
	)
)
title NEST Gates Rally on your home network
node scripts\serve.js --lan
pause

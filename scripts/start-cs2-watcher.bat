@echo off
set INGEST_URL=http://localhost:3000/api/ingest/cs2
set INGEST_TOKEN=paste-your-personal-token-here
set CS2_MODE=logs
set CS2_GAME_DIR=C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo
node "%~dp0cs2-watcher.mjs"
pause

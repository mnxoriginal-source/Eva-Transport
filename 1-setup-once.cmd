@echo off
rem One-time setup for EVA Transport on a new PC. See START_HERE.md
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run\setup-once.ps1"

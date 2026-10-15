@echo off
rem Local single-user mode: no login, reachable only from this PC (127.0.0.1).
cd /d "%~dp0"
set RB_NO_LOGIN=1
start "" http://localhost:3000/dashboard.html
"C:\Users\h.bukhari\AppData\Local\hermes\node\node.exe" server.js

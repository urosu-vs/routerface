@echo off
chcp 65001 >nul
title RouterFace
cd /d "%~dp0"
echo.
echo  RouterFace - zagon
echo  ==================
echo.

REM ---------- 1. ali sta namescena Python in Node.js ----------
set "PY="
py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY ( python -c "import sys" >nul 2>nul && set "PY=python" )
if not defined PY (
  echo  [NAPAKA] Python ni namescen ali ni v PATH.
  echo  Namesti ga s https://www.python.org/downloads/ in obkljukaj "Add python.exe to PATH".
  goto :napaka
)
%PY% --version
set "HASNPM="
where npm >nul 2>nul && set "HASNPM=1"
if not defined HASNPM if not exist frontend\dist\index.html (
  echo  [NAPAKA] Node.js ni namescen in frontend ni zgrajen.
  echo  Namesti ga s https://nodejs.org/ ^(LTS^) in nato ponovno odpri to okno.
  goto :napaka
)

REM ---------- 2. Python okolje in knjiznice ----------
if not exist backend\.venv\Scripts\python.exe (
  echo.
  echo  [1/4] Ustvarjam Python okolje ...
  %PY% -m venv backend\.venv || goto :napaka
)
set "VPY=%~dp0backend\.venv\Scripts\python.exe"
echo  [2/4] Namescam Python knjiznice ^(prvic traja nekaj minut^) ...
"%VPY%" -m pip install -q --disable-pip-version-check -r backend\requirements.txt || goto :napaka

REM ---------- 3. frontend ----------
if not defined HASNPM (
  echo  [3/4] Node.js ni namescen - uporabim ze zgrajen frontend.
  goto :zagon
)
echo  [3/4] Gradim frontend ...
pushd frontend
if not exist node_modules (
  call npm install --no-audit --no-fund || ( popd & goto :napaka )
)
call npm run build || ( popd & goto :napaka )
popd

:zagon
REM ---------- 4. zagon ----------
echo.
echo  [4/4] RouterFace tece na:  http://localhost:8000
echo        API dokumentacija:   http://localhost:8000/docs
echo        Ustavis s Ctrl + C.
echo.
REM brskalnik odpri sele cez 5 sekund, ko se streznik ze zazene
start "" /b cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:8000"
pushd backend
"%VPY%" -m uvicorn app.main:app --host 0.0.0.0 --port 8000
popd
echo.
echo  Streznik se je ustavil.
pause
exit /b 0

:napaka
echo.
echo  Zagon se je ustavil zaradi napake zgoraj.
echo  Naredi posnetek tega okna in ga poslji, da ugotoviva, kaj je narobe.
pause
exit /b 1
